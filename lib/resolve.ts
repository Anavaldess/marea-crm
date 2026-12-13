/**
 * IDENTITY RESOLUTION
 *
 * Decides which source rows are the same human, and records every decision.
 * Runs in passes, strongest signal first. A row resolved by an earlier pass is never reconsidered.
 *
 *   Pass 1  Exact match on normalised email ......................... high   -> link automatically
 *   Pass 2  No usable email: exact match on normalised phone,
 *           or on the beach-hut loyalty card number ................. high   -> link automatically
 *   Pass 3  Same phone on two contacts with different emails ......... medium -> merge, and FLAG for review
 *   Pass 4  Same first name + first surname + same birth date,
 *           no email/phone/card in common ........................... low    -> NOT merged, queued for review
 *   Pass 5  Nothing matched .......................................... the row becomes its own contact
 *
 * (Pass 4 is executed after pass 5 so it also sees the contacts pass 5 just created.)
 *
 * Idempotent: only source rows without a contact_source_link are processed, every insert has a
 * unique key, so running it twice creates nothing the second time.
 */
import type { Sql } from "./db";
import type { TransactionSql } from "postgres";
import { normEmail, normPhone, normCard, normDate, normAmount, normBool, displayName, nameKey } from "./normalize";

type Src = "app" | "shop" | "courses";
interface Rec {
  source: Src; rawId: number; key: string;
  email: string | null; phone: string | null; card: string | null; appUser: string | null;
  name: string | null; nameKey: string | null; birth: string | null; city: string | null;
  at: string | null;                 // local ISO timestamp
  interaction: { type: string; category: string; detail: string | null; amount: number | null; channel: string } | null;
  consents: { channel: "email" | "whatsapp"; granted: boolean }[];
}
type Kind = "email" | "phone" | "card" | "app_user";

export interface ResolutionCounts {
  run_id: number;
  rows_in: number;
  pass1_email: { rows: number; contacts_created: number };
  pass2_phone_or_card: { rows: number; on_phone: number; on_card: number };
  pass3_phone_conflict_merged: { contacts_merged: number; rows_moved: number };
  pass4_queued_for_review: { pairs: number };
  pass5_no_match: { rows: number; contacts_created: number };
  interactions_created: number;
  exact_duplicate_rows: number;
  rows_with_unparseable_date: number;
  consent_events_created: number;
  nulls: Record<string, number>;
}

// ---------------------------------------------------------------- normalise raw rows
function toRecords(src: Src, rows: Record<string, string>[], nulls: Record<string, number>): Rec[] {
  const bump = (k: string) => (nulls[k] = (nulls[k] ?? 0) + 1);
  const prevOptIn = new Map<string, boolean>();
  return rows.map((r) => {
    let rec: Rec;
    if (src === "app") {
      const optIn = normBool(r.marketing_opt_in);
      const consents: Rec["consents"] = [];
      // a consent event only when the state changes (first event of the account, or a later switch)
      if (optIn != null && prevOptIn.get(r.app_user_id) !== optIn) consents.push({ channel: "email", granted: optIn });
      if (optIn != null) prevOptIn.set(r.app_user_id, optIn);
      const t = r.event_type;
      const category = t === "shop_order" ? "gear" : t === "account_created" ? "signup" : "surfing";
      rec = {
        source: src, rawId: Number(r.raw_id), key: r.app_event_id,
        email: normEmail(r.email), phone: normPhone(r.phone), card: null, appUser: r.app_user_id?.trim() || null,
        name: displayName(r.full_name), nameKey: nameKey(r.full_name), birth: normDate(r.birth_date)?.slice(0, 10) ?? null, city: null,
        at: normDate(r.event_at),
        interaction: { type: t, category, detail: r.product || null, amount: normAmount(r.price_eur), channel: "app" },
        consents,
      };
    } else if (src === "shop") {
      rec = {
        source: src, rawId: Number(r.raw_id), key: r.ticket_id,
        email: null, phone: normPhone(r.card_phone), card: normCard(r.card_number), appUser: null,
        name: null, nameKey: null, birth: null, city: null,   // holder_name is a barista's abbreviation ("MARIA L."): not used
        at: normDate(r.sold_at),
        interaction: { type: "shop_purchase", category: r.category, detail: r.item, amount: normAmount(r.amount_eur), channel: "shop" },
        consents: [],
      };
    } else {
      const form = r.form;
      const consents: Rec["consents"] = [];
      const nl = normBool(r.consent_newsletter), wa = normBool(r.consent_whatsapp);
      if (nl != null) consents.push({ channel: "email", granted: nl });
      if (wa != null) consents.push({ channel: "whatsapp", granted: wa });
      rec = {
        source: src, rawId: Number(r.raw_id), key: r.signup_id,
        email: normEmail(r.email), phone: normPhone(r.mobile), card: null, appUser: null,
        name: displayName(r.full_name), nameKey: nameKey(r.full_name), birth: normDate(r.birth_date)?.slice(0, 10) ?? null,
        city: r.city?.trim() || null, at: normDate(r.signed_up_on),
        interaction: {
          type: form === "course" ? "course_signup" : form, category: form === "birthday_party" ? "party" : form === "course" ? "course" : "signup",
          detail: r.course || null, amount: normAmount(r.price_eur), channel: "web",
        },
        consents,
      };
    }
    if (src !== "shop" && !rec.email) bump(`${src}.email`);
    if (!rec.phone) bump(`${src}.phone`);
    if (src !== "shop" && !rec.name) bump(`${src}.name`);
    if (!rec.at) bump(`${src}.date`);
    if (src === "shop" && !rec.card) bump(`shop.card`);
    return rec;
  });
}

// ---------------------------------------------------------------- the routine
export async function runResolution(sql: Sql): Promise<ResolutionCounts> {
  return sql.begin(async (tx) => {
    // serialise concurrent runs
    await tx`select pg_advisory_xact_lock(424242)`;
    const nulls: Record<string, number> = {};
    const unresolved = (table: string, src: Src) => tx`
      select s.* from ${tx(table)} s
      where not exists (select 1 from contact_source_link l where l.source_name = ${src} and l.source_row_id = s.raw_id)
      order by s.raw_id`;
    const recs: Rec[] = [
      ...toRecords("app", (await unresolved("source_app", "app")) as unknown as Record<string, string>[], nulls),
      ...toRecords("shop", (await unresolved("source_shop", "shop")) as unknown as Record<string, string>[], nulls),
      ...toRecords("courses", (await unresolved("source_courses", "courses")) as unknown as Record<string, string>[], nulls),
    ];
    // chronological order, so the first appearance of a person mints their id
    recs.sort((a, b) => (a.at ?? "9999").localeCompare(b.at ?? "9999") || a.source.localeCompare(b.source) || a.rawId - b.rawId);

    const [{ run_id }] = await tx`insert into resolution_run (rows_in) values (${recs.length}) returning run_id`;

    // index of every identifier already known for a live contact
    const index = new Map<string, Set<number>>();
    const ik = (k: Kind, v: string) => `${k}:${v}`;
    for (const r of await tx`select i.kind, i.value_norm, i.contact_id from contact_identifier i join contact c using (contact_id) where c.merged_into is null`)
      (index.get(ik(r.kind, r.value_norm)) ?? index.set(ik(r.kind, r.value_norm), new Set()).get(ik(r.kind, r.value_norm))!).add(r.contact_id);
    const newIdentifiers: { contact_id: number; kind: Kind; value_norm: string; source_name: string }[] = [];
    const addId = (contactId: number, kind: Kind, value: string | null, src: Src) => {
      if (!value) return;
      const k = ik(kind, value);
      const set = index.get(k) ?? index.set(k, new Set()).get(k)!;
      if (!set.has(contactId)) { set.add(contactId); newIdentifiers.push({ contact_id: contactId, kind, value_norm: value, source_name: src }); }
    };
    const registerAll = (cid: number, r: Rec) => {
      addId(cid, "email", r.email, r.source); addId(cid, "phone", r.phone, r.source);
      addId(cid, "card", r.card, r.source); addId(cid, "app_user", r.appUser, r.source);
    };
    const first = (k: Kind, v: string | null) => { if (!v) return null; const s = index.get(ik(k, v)); return s && s.size ? Math.min(...s) : null; };

    // New contacts are minted in bulk: ids are reserved from the sequence 500 at a time and the rows
    // are written in one insert, so a run costs a handful of round trips to the database, not one per person.
    const idPool: number[] = [];
    const minted: Record<string, unknown>[] = [];
    async function mint(r: Rec): Promise<number> {
      if (!idPool.length) {
        const ids = await tx`select nextval(pg_get_serial_sequence('contact', 'contact_id'))::bigint as id from generate_series(1, 500)`;
        idPool.push(...ids.map((x) => Number(x.id)).sort((a, b) => a - b));
      }
      const contact_id = idPool.shift()!;
      const [first_name, ...rest] = (r.name ?? "").split(" ");
      minted.push({ contact_id, email_norm: r.email, phone_norm: r.phone, first_name: first_name || null, last_name: rest.join(" ") || null,
        name_key: r.nameKey, birth_date: r.birth, city: r.city });
      return contact_id;
    }

    type Link = { contact_id: number; source_name: Src; source_row_id: number; match_method: string; match_pass: number; match_score: number; original_contact_id: number; run_id: number; flagged: boolean };
    const links: Link[] = [];
    const assigned = new Map<Rec, number>();
    const link = (r: Rec, cid: number, method: string, pass: number, score: number) => {
      links.push({ contact_id: cid, source_name: r.source, source_row_id: r.rawId, match_method: method, match_pass: pass, match_score: score, original_contact_id: cid, run_id, flagged: false });
      assigned.set(r, cid);
      registerAll(cid, r);
    };

    // ---- PASS 1: exact normalised email
    let p1rows = 0, p1created = 0;
    for (const r of recs) {
      if (!r.email) continue;
      const cid = first("email", r.email);
      if (cid != null) link(r, cid, "email_exact", 1, 1.0);
      else { link(r, await mint(r), "new_contact", 1, 1.0); p1created++; }
      p1rows++;
    }

    // ---- PASS 2: no email -> exact phone, else exact beach-hut card
    let p2phone = 0, p2card = 0;
    const leftovers: Rec[] = [];
    for (const r of recs) {
      if (assigned.has(r)) continue;
      const byPhone = first("phone", r.phone);
      if (byPhone != null) { link(r, byPhone, "phone_exact", 2, 0.95); p2phone++; continue; }
      const byCard = first("card", r.card);
      if (byCard != null) { link(r, byCard, "card_exact", 2, 0.95); p2card++; continue; }
      leftovers.push(r);
    }

    // ---- PASS 5 (runs before 4): nothing matched -> own contact. Rows that share a phone or card
    // with each other become ONE new contact (pass-2 logic applied within the leftovers).
    let p5rows = 0, p5created = 0;
    for (const r of leftovers) {
      const cid = first("phone", r.phone) ?? first("card", r.card);
      if (cid != null) {
        // shares a phone/card with a contact pass 5 created a moment ago: same deterministic rule as pass 2
        const onPhone = r.phone != null && first("phone", r.phone) === cid;
        link(r, cid, onPhone ? "phone_exact" : "card_exact", 2, 0.95);
        if (onPhone) p2phone++; else p2card++;
      }
      else { link(r, await mint(r), "new_contact", 5, 1.0); p5created++; p5rows++; }
    }

    for (let i = 0; i < minted.length; i += 1000)
      await tx`insert into contact (contact_id, email_norm, phone_norm, first_name, last_name, name_key, birth_date, city)
               select contact_id, email_norm, phone_norm, first_name, last_name, name_key, birth_date::date, city
               from jsonb_to_recordset(${tx.json(minted.slice(i, i + 1000) as never)})
                 as x(contact_id bigint, email_norm text, phone_norm text, first_name text, last_name text, name_key text, birth_date text, city text)`;

    // fill gaps in golden records from later rows (names, birth date, city, phone)
    const fill = new Map<number, Partial<Record<"first_name" | "last_name" | "name_key" | "birth_date" | "city" | "phone_norm" | "email_norm", string>>>();
    for (const r of recs) {
      const cid = assigned.get(r)!;
      const f = fill.get(cid) ?? fill.set(cid, {}).get(cid)!;
      if (r.name && !f.first_name) { const [a, ...b] = r.name.split(" "); f.first_name = a; if (b.length) f.last_name = b.join(" "); }
      if (r.nameKey && !f.name_key) f.name_key = r.nameKey;
      if (r.birth && !f.birth_date) f.birth_date = r.birth;
      if (r.city && !f.city) f.city = r.city;
      if (r.phone && !f.phone_norm) f.phone_norm = r.phone;
      if (r.email && !f.email_norm) f.email_norm = r.email;
    }
    const fillRows = [...fill.entries()].map(([contact_id, f]) => ({ contact_id, ...f }));
    if (fillRows.length)
      await tx`
        update contact c set
          first_name = coalesce(c.first_name, x.first_name), last_name = coalesce(c.last_name, x.last_name),
          name_key = coalesce(c.name_key, x.name_key), birth_date = coalesce(c.birth_date, x.birth_date::date),
          city = coalesce(c.city, x.city), phone_norm = coalesce(c.phone_norm, x.phone_norm), email_norm = coalesce(c.email_norm, x.email_norm)
        from jsonb_to_recordset(${tx.json(fillRows as never)}) as x(contact_id bigint, first_name text, last_name text, name_key text, birth_date text, city text, phone_norm text, email_norm text)
        where c.contact_id = x.contact_id`;

    // write identifiers and links
    for (let i = 0; i < newIdentifiers.length; i += 1000)
      await tx`insert into contact_identifier ${tx(newIdentifiers.slice(i, i + 1000))} on conflict do nothing`;
    for (let i = 0; i < links.length; i += 1000)
      await tx`insert into contact_source_link ${tx(links.slice(i, i + 1000))} on conflict (source_name, source_row_id) do nothing`;

    // interactions and consent (one per source key: exact duplicate rows count once)
    const inter = recs.filter(r => r.interaction && r.at).map(r => ({
      contact_id: assigned.get(r)!, occurred_local: r.at, type: r.interaction!.type, category: r.interaction!.category,
      detail: r.interaction!.detail, amount_eur: r.interaction!.amount, channel: r.interaction!.channel, source_name: r.source, source_key: r.key,
    }));
    let interactions_created = 0;
    for (let i = 0; i < inter.length; i += 2000) {
      const res = await tx`
        insert into interaction (contact_id, occurred_at, type, category, detail, amount_eur, channel, source_name, source_key)
        select contact_id, (occurred_local::timestamp at time zone 'Europe/Madrid'), type, category, detail, amount_eur, channel, source_name, source_key
        from jsonb_to_recordset(${tx.json(inter.slice(i, i + 2000) as never)})
          as x(contact_id bigint, occurred_local text, type text, category text, detail text, amount_eur numeric, channel text, source_name text, source_key text)
        on conflict (source_name, source_key) do nothing`;
      interactions_created += res.count;
    }
    const keysSeen = new Set<string>(); let dupRows = 0;
    for (const r of recs) { const k = `${r.source}:${r.key}`; if (keysSeen.has(k)) dupRows++; keysSeen.add(k); }

    const cons = recs.filter(r => r.at).flatMap(r => r.consents.map(c => ({
      contact_id: assigned.get(r)!, channel: c.channel, granted: c.granted, captured_local: r.at, source_name: r.source, source_key: r.key,
    })));
    let consent_events_created = 0;
    if (cons.length) {
      const res = await tx`
        insert into consent_event (contact_id, channel, granted, captured_at, source_name, source_key)
        select contact_id, channel, granted, (captured_local::timestamp at time zone 'Europe/Madrid'), source_name, source_key
        from jsonb_to_recordset(${tx.json(cons as never)}) as x(contact_id bigint, channel text, granted boolean, captured_local text, source_name text, source_key text)
        on conflict do nothing`;
      consent_events_created = res.count;
    }

    // ---- PASS 3: one phone on several live contacts (different emails) -> merge into the oldest id, flagged
    let merged = 0, rowsMoved = 0;
    const conflicts = await tx`
      select i.value_norm as phone, array_agg(distinct i.contact_id order by i.contact_id) as ids
      from contact_identifier i join contact c using (contact_id)
      where i.kind = 'phone' and c.merged_into is null
      group by i.value_norm having count(distinct i.contact_id) > 1`;
    for (const { phone, ids } of conflicts) {
      const [survivor, ...losers] = (ids as number[]).map(Number);
      for (const loser of losers) {
        rowsMoved += await mergeContacts(tx, survivor, loser, 3, "same phone, different emails", phone, run_id);
        merged++;
      }
    }

    // ---- PASS 4: same name key + same birth date, nothing in common -> review queue only
    const queued = await tx`
      insert into match_review (contact_id_a, contact_id_b, reason, match_score)
      select a.contact_id, b.contact_id, 'same first name + first surname + birth date; no email, phone or card in common', 0.6
      from contact a join contact b
        on a.name_key = b.name_key and a.birth_date = b.birth_date and a.contact_id < b.contact_id
      where a.merged_into is null and b.merged_into is null and a.name_key is not null and a.birth_date is not null
        and not exists (select 1 from contact_identifier ia join contact_identifier ib
                          on ia.kind = ib.kind and ia.value_norm = ib.value_norm
                        where ia.contact_id = a.contact_id and ib.contact_id = b.contact_id)
      on conflict do nothing`;

    // derived fields on the golden record
    await tx`
      update contact c set surf_level = x.level
      from (select distinct on (l.contact_id) l.contact_id, s.level
            from contact_source_link l join source_courses s on l.source_name = 'courses' and l.source_row_id = s.raw_id
            where coalesce(trim(s.level), '') <> ''
            order by l.contact_id, to_date(s.signed_up_on, 'DD/MM/YYYY') desc) x
      where c.contact_id = x.contact_id and c.surf_level is distinct from x.level`;
    await tx`update contact c set lifecycle_stage = p.lifecycle_stage from contact_profile p
             where p.contact_id = c.contact_id and c.lifecycle_stage <> p.lifecycle_stage`;

    // fresh planner statistics after a big load, so the derived view stays fast
    await tx`analyze contact, contact_identifier, contact_source_link, interaction, consent_event`;

    const counts: ResolutionCounts = {
      run_id, rows_in: recs.length,
      pass1_email: { rows: p1rows, contacts_created: p1created },
      pass2_phone_or_card: { rows: p2phone + p2card, on_phone: p2phone, on_card: p2card },
      pass3_phone_conflict_merged: { contacts_merged: merged, rows_moved: rowsMoved },
      pass4_queued_for_review: { pairs: queued.count },
      pass5_no_match: { rows: p5rows, contacts_created: p5created },
      interactions_created, exact_duplicate_rows: dupRows,
      rows_with_unparseable_date: recs.filter(r => !r.at).length,
      consent_events_created, nulls,
    };
    await tx`update resolution_run set counts = ${tx.json(counts as never)} where run_id = ${run_id}`;
    return counts;
  }) as Promise<ResolutionCounts>;
}

/**
 * Merge loser into survivor. The loser row is KEPT, with merged_into pointing at the survivor,
 * so anything that still references the old id resolves. Links keep original_contact_id, so the
 * merge can be undone. Returns how many source rows moved.
 */
export async function mergeContacts(tx: Sql | TransactionSql, survivor: number, loser: number, pass: number, reason: string, shared: string | null, runId: number | null) {
  await tx`update contact set merged_into = ${survivor} where contact_id = ${loser}`;
  // anything that pointed at the loser before (earlier merges) now points at the survivor
  await tx`update contact set merged_into = ${survivor} where merged_into = ${loser}`;
  const moved = await tx`update contact_source_link set contact_id = ${survivor}, flagged = flagged or ${pass === 3} where contact_id = ${loser}`;
  await tx`update interaction set contact_id = ${survivor} where contact_id = ${loser}`;
  await tx`update consent_event set contact_id = ${survivor} where contact_id = ${loser}`;
  // move the loser's identifiers (a second email, a card...) to the survivor; drop the ones the survivor already has
  await tx`update contact_identifier l set contact_id = ${survivor}
           where l.contact_id = ${loser}
             and not exists (select 1 from contact_identifier s where s.contact_id = ${survivor} and s.kind = l.kind and s.value_norm = l.value_norm)`;
  await tx`delete from contact_identifier where contact_id = ${loser}`;
  await tx`update contact s set
             first_name = coalesce(s.first_name, l.first_name), last_name = coalesce(s.last_name, l.last_name),
             name_key = coalesce(s.name_key, l.name_key), birth_date = coalesce(s.birth_date, l.birth_date),
             city = coalesce(s.city, l.city), phone_norm = coalesce(s.phone_norm, l.phone_norm), email_norm = coalesce(s.email_norm, l.email_norm),
             surf_level = coalesce(s.surf_level, l.surf_level)
           from contact l where s.contact_id = ${survivor} and l.contact_id = ${loser}`;
  await tx`insert into contact_merge (survivor_id, loser_id, match_pass, reason, shared_value, run_id)
           values (${survivor}, ${loser}, ${pass}, ${reason}, ${shared}, ${runId})`;
  return moved.count;
}
