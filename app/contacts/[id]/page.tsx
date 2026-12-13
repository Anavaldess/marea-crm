import Link from "next/link";
import { notFound } from "next/navigation";
import { db, inOrder } from "@/lib/db";
import { DAYS } from "@/lib/segments";
import { Card, Consent, H1, Stage, Table, fmtDate, fmtDateTime, fmtEur, fmtInt } from "@/components/ui";

export const dynamic = "force-dynamic";

const METHOD: Record<string, string> = {
  email_exact: "Pass 1 · same email",
  new_contact: "New contact (first time seen)",
  phone_exact: "Pass 2 · same phone, no email",
  card_exact: "Pass 2 · same loyalty card",
};
const SRC: Record<string, string> = { app: "Booking app", shop: "Beach hut till", courses: "Web forms" };

export default async function ContactPage({ params }: PageProps<"/contacts/[id]">) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const sql = db();

  const [c] = await sql`select * from contact where contact_id = ${id}`;
  if (!c) notFound();

  // A dead id still resolves: it points at the survivor.
  if (c.merged_into) {
    const [m] = await sql`select * from contact_merge where loser_id = ${id} order by merge_id desc limit 1`;
    return (
      <div>
        <H1>Contact #{id} was merged</H1>
        <Card>
          <p>
            This identifier is kept on purpose so that anything that still points at it resolves. It now points at{" "}
            <Link className="text-sky-700 underline" href={`/contacts/${c.merged_into}`}>contact #{c.merged_into}</Link>.
          </p>
          {m && <p className="text-sm text-stone-600 mt-2">Merged in pass {m.match_pass}: {m.reason} (shared value {m.shared_value}) on {fmtDateTime(m.merged_at)}.</p>}
        </Card>
      </div>
    );
  }

  const [[p], identifiers, links, timeline, consents, merges, reviews] = await inOrder([
    sql`select * from contact_profile where contact_id = ${id}`,
    sql`select * from contact_identifier where contact_id = ${id} order by kind, first_seen`,
    sql`select l.*, coalesce(a.app_event_id, f.ticket_id, s.signup_id) as native_id,
               coalesce(a.full_name, f.holder_name, s.full_name) as raw_name,
               coalesce(a.email, s.email) as raw_email, coalesce(a.phone, f.card_phone, s.mobile) as raw_phone,
               f.card_number as raw_card, coalesce(a.event_at, f.sold_at, s.signed_up_on) as raw_date
        from contact_source_link l
        left join source_app a on l.source_name = 'app' and a.raw_id = l.source_row_id
        left join source_shop f on l.source_name = 'shop' and f.raw_id = l.source_row_id
        left join source_courses s on l.source_name = 'courses' and s.raw_id = l.source_row_id
        where l.contact_id = ${id} order by l.source_name, l.source_row_id`,
    sql`select * from interaction where contact_id = ${id} order by occurred_at desc`,
    sql`select * from consent_event where contact_id = ${id} order by captured_at desc`,
    sql`select m.*, l.first_name, l.last_name, l.email_norm from contact_merge m join contact l on l.contact_id = m.loser_id where m.survivor_id = ${id}`,
    sql`select r.*, case when r.contact_id_a = ${id} then r.contact_id_b else r.contact_id_a end as other_id
        from match_review r where (r.contact_id_a = ${id} or r.contact_id_b = ${id})`,
  ]);

  // Show the link table grouped: per source, how many rows and by which rule, plus a sample of raw rows.
  const bySource = new Map<string, typeof links>();
  for (const l of links) (bySource.get(l.source_name) ?? bySource.set(l.source_name, [] as never).get(l.source_name)!).push(l);
  const methodCounts = (rows: typeof links) => Object.entries(rows.reduce<Record<string, number>>((a, l) => ((a[l.match_method] = (a[l.match_method] ?? 0) + 1), a), {}));

  const name = [p.first_name, p.last_name].filter(Boolean).join(" ") || "(no name)";
  return (
    <div className="space-y-4">
      <div className="text-sm"><Link href="/contacts" className="text-stone-500 underline">← Contacts</Link></div>
      <H1 sub={<>Contact #{id} · minted by the CRM, owned by no source system</>}>
        {name} <Stage stage={p.lifecycle_stage} />
      </H1>

      {(merges.length > 0 || reviews.length > 0) && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm space-y-1">
          {merges.map((m) => (
            <p key={m.merge_id}>
              ⚑ Flagged merge: contact <Link className="underline" href={`/contacts/${m.loser_id}`}>#{m.loser_id}</Link>{" "}
              ({[m.first_name, m.last_name].filter(Boolean).join(" ")}, {m.email_norm}) was merged into this one in pass {m.match_pass} because they share
              phone {m.shared_value}. {m.first_name && p.first_name && m.first_name !== p.first_name ? <b>The first names differ: check whether this is a family sharing a phone.</b> : "Names agree."}
            </p>
          ))}
          {reviews.map((r) => (
            <p key={r.review_id}>
              ? In the review queue with <Link className="underline" href={`/contacts/${r.other_id}`}>contact #{r.other_id}</Link>: {r.reason}. Not merged automatically.
            </p>
          ))}
        </div>
      )}

      <div className="grid md:grid-cols-3 gap-4">
        <Card title="Golden record">
          <dl className="text-sm grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-stone-500">Email</dt><dd>{p.email_norm ?? "—"}</dd>
            <dt className="text-stone-500">Phone</dt><dd>{p.phone_norm ?? "—"}</dd>
            <dt className="text-stone-500">Born</dt><dd>{p.birth_date ? fmtDate(p.birth_date) : "—"}</dd>
            <dt className="text-stone-500">City</dt><dd>{p.city ?? "—"}</dd>
            <dt className="text-stone-500">Level</dt><dd>{p.surf_level ?? "—"}</dd>
            <dt className="text-stone-500">Consent</dt>
            <dd className="space-x-1">
              <Consent channel="email" granted={p.consent_email} reachable={p.reachable_email} />
              <Consent channel="whatsapp" granted={p.consent_whatsapp} reachable={p.reachable_whatsapp} />
            </dd>
          </dl>
          <h3 className="text-xs uppercase tracking-wide text-stone-500 mt-4 mb-1">Every identifier seen</h3>
          <ul className="text-xs space-y-0.5">
            {identifiers.map((i) => <li key={i.kind + i.value_norm}><span className="text-stone-500 w-16 inline-block">{i.kind}</span> {i.value_norm} <span className="text-stone-400">({i.source_name})</span></li>)}
          </ul>
        </Card>
        <Card title="Derived attributes" className="md:col-span-2">
          <p className="text-xs text-stone-500 -mt-2 mb-3">Computed from the interactions below. Nobody types these in.</p>
          <dl className="text-sm grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ["Surf lessons", fmtInt(p.lessons_total)],
              ["Lessons, last 90 days", fmtInt(p.lessons_90d)],
              ["First lesson", fmtDate(p.first_lesson)],
              ["Last lesson", fmtDate(p.last_lesson)],
              ["Days since last purchase", p.days_since_last_purchase ?? "—"],
              ["Spend, 12 months", fmtEur(p.spend_12m)],
              ["Spend, all time", fmtEur(p.spend_total)],
              ["Value decile", p.value_decile === 1 ? "Top 10%" : p.value_decile],
              ["Bono lessons left", p.bono_buyer ? p.bono_sessions_left : "no bono"],
              ["Surf Club member", p.is_member ? "yes" : "no"],
              ["Usually surfs", p.preferred_isodow ? `${DAYS[p.preferred_isodow]} ${p.preferred_time ?? ""}` : "—"],
              ["Bar purchases", fmtInt(p.bar_purchases)],
            ].map(([k, v]) => (
              <div key={k as string}><dt className="text-xs text-stone-500">{k}</dt><dd className="font-medium tabular-nums">{v}</dd></div>
            ))}
          </dl>
        </Card>
      </div>

      <Card title={<>Sources resolved into this contact <span className="text-stone-400 font-normal">· {links.length} rows from {bySource.size} systems</span></>}>
        <p className="text-xs text-stone-500 -mt-2 mb-3">Read from the link table: each raw row, exactly as it arrived, and the rule that attached it here.</p>
        <div className="space-y-4">
          {[...bySource].map(([src, rows]) => (
            <div key={src}>
              <div className="text-sm font-medium">{SRC[src]} <span className="text-stone-500 font-normal">· {rows.length} rows · {methodCounts(rows).map(([m, n]) => `${n} × ${METHOD[m] ?? m}`).join(", ")}{rows.some((r) => r.flagged) ? " · ⚑ flagged" : ""}</span></div>
              <Table head={["Source id", "Name as typed", "Email as typed", "Phone as typed", "Card", "Date as typed", "Rule"]}>
                {rows.slice(0, 6).map((l) => (
                  <tr key={l.link_id}>
                    <td className="py-1 pr-3 font-mono text-xs">{l.native_id}</td>
                    <td className="py-1 pr-3 font-mono text-xs">{l.raw_name || "—"}</td>
                    <td className="py-1 pr-3 font-mono text-xs">{l.raw_email ? `"${l.raw_email}"` : "—"}</td>
                    <td className="py-1 pr-3 font-mono text-xs">{l.raw_phone || "—"}</td>
                    <td className="py-1 pr-3 font-mono text-xs">{l.raw_card || "—"}</td>
                    <td className="py-1 pr-3 font-mono text-xs">{l.raw_date}</td>
                    <td className="py-1 pr-3 text-xs">{METHOD[l.match_method] ?? l.match_method}{l.flagged ? " ⚑" : ""}{l.original_contact_id !== l.contact_id ? ` (was #${l.original_contact_id})` : ""}</td>
                  </tr>
                ))}
              </Table>
              {rows.length > 6 && <p className="text-xs text-stone-500 mt-1">…and {rows.length - 6} more rows from this source.</p>}
            </div>
          ))}
        </div>
      </Card>

      <div className="grid md:grid-cols-3 gap-4">
        <Card title={<>Timeline <span className="text-stone-400 font-normal">· {timeline.length} interactions, all sources</span></>} className="md:col-span-2">
          <div className="max-h-[32rem] overflow-y-auto">
            <Table head={["When", "What", "Detail", "Amount", "Channel"]}>
              {timeline.map((t) => (
                <tr key={t.interaction_id}>
                  <td className="py-1 pr-3 whitespace-nowrap tabular-nums">{fmtDateTime(t.occurred_at)}</td>
                  <td className="py-1 pr-3">{t.type.replaceAll("_", " ")}</td>
                  <td className="py-1 pr-3 text-stone-600">{t.detail ?? ""}</td>
                  <td className="py-1 pr-3 tabular-nums">{Number(t.amount_eur) ? fmtEur(t.amount_eur) : ""}</td>
                  <td className="py-1 pr-3"><span className="text-xs rounded bg-stone-100 px-1.5 py-0.5">{t.channel}</span></td>
                </tr>
              ))}
            </Table>
          </div>
        </Card>
        <Card title="Consent history">
          <p className="text-xs text-stone-500 -mt-2 mb-3">The most recent event per channel wins. No event means no consent.</p>
          {consents.length === 0 && <p className="text-sm text-stone-500">No consent recorded on any channel.</p>}
          <ul className="text-sm space-y-1">
            {consents.map((e) => (
              <li key={e.consent_id}>
                <span className={e.granted ? "text-emerald-700" : "text-red-700"}>{e.granted ? "granted" : "refused"}</span> · {e.channel}{" "}
                <span className="text-stone-500">· {fmtDate(e.captured_at)} · {SRC[e.source_name]}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
