import { db } from "@/lib/db";
import { Card, H1, Table, fmtInt } from "@/components/ui";

export const dynamic = "force-dynamic";

const DIAGRAM = `
  RAW SOURCES (untouched, all text)              LINK TABLE                         THE PERSON
 ┌──────────────────────────┐
 │ source_app               │──┐
 │ app_event_id, app_user_id│  │     ┌───────────────────────────┐        ┌──────────────────────────┐
 │ full_name, email, phone  │  │     │ contact_source_link       │        │ contact                  │
 └──────────────────────────┘  │     │ source_name, source_row_id│  N : 1 │ contact_id  (minted, PK) │
 ┌──────────────────────────┐  ├────▶│ match_method, match_pass  │───────▶│ email_norm, phone_norm   │
 │ source_shop   (no email) │  │1:0..1 match_score, flagged     │        │ name, birth_date, city   │
 │ ticket_id, card_number   │──┤     │ original_contact_id       │        │ lifecycle_stage (derived)│
 │ card_phone               │  │     └───────────────────────────┘        │ merged_into ──▶ contact  │
 └──────────────────────────┘  │                                          └──────────────────────────┘
 ┌──────────────────────────┐  │                                             │1        │1        │1
 │ source_courses           │──┘                                             │N        │N        │N
 │ signup_id, full_name     │                    ┌───────────────────┐ ┌───────────────┐ ┌────────────────────┐
 │ email, mobile, birth_date│                    │ contact_identifier│ │ interaction   │ │ consent_event      │
 └──────────────────────────┘                    │ kind, value_norm  │ │ occurred_at,  │ │ channel, granted,  │
                                                 │ (email/phone/card)│ │ type, amount  │ │ captured_at        │
                                                 └───────────────────┘ └───────────────┘ └────────────────────┘
  GOVERNANCE:  contact_merge (survivor ◀── loser, why)  ·  match_review (pass-4 queue)  ·  segment (rule as JSON)
`;

const TABLES: [string, string, string][] = [
  ["contact", "one person, customer or prospect", "contact_id (minted), email_norm, phone_norm, first/last name, birth_date, city, surf_level, lifecycle_stage, merged_into"],
  ["contact_identifier", "one matching key seen for a person", "contact_id, kind (email | phone | card | app_user), value_norm, source_name"],
  ["source_app", "one app event as exported", "app_event_id, app_user_id, full_name, email, phone, birth_date, event_type, product, event_at, price_eur, marketing_opt_in"],
  ["source_shop", "one beach-hut till ticket (no email)", "ticket_id, card_number, holder_name, card_phone, sold_at, item, category, amount_eur"],
  ["source_courses", "one web form submission", "signup_id, full_name, email, mobile, birth_date, city, form, course, level, signed_up_on, price_eur, consent_newsletter, consent_whatsapp"],
  ["contact_source_link", "one source row resolved into one person", "contact_id, source_name, source_row_id, match_method, match_pass, match_score, flagged, original_contact_id"],
  ["interaction", "one thing that happened", "contact_id, occurred_at, type, category, detail, amount_eur, channel, source_name, source_key"],
  ["consent_event", "one consent given or withdrawn", "contact_id, channel, granted, captured_at, source_name, source_key"],
  ["contact_merge", "one merge (the trail)", "survivor_id, loser_id, match_pass, reason, shared_value"],
  ["match_review", "one pair a human must decide on", "contact_id_a, contact_id_b, reason, status"],
  ["segment", "one audience rule", "segment_id, name, purpose, definition (JSON)"],
  ["contact_profile (view)", "derived attributes per live person", "lessons, recency, spend 12m, value decile, bono sessions left, preferred day/time, lifecycle, consent & reachability"],
];

export default async function Model() {
  const sql = db();
  const counts = await sql`
    select 'contact' t, count(*)::int n from contact union all select 'contact_identifier', count(*)::int from contact_identifier
    union all select 'source_app', count(*)::int from source_app union all select 'source_shop', count(*)::int from source_shop
    union all select 'source_courses', count(*)::int from source_courses union all select 'contact_source_link', count(*)::int from contact_source_link
    union all select 'interaction', count(*)::int from interaction union all select 'consent_event', count(*)::int from consent_event
    union all select 'contact_merge', count(*)::int from contact_merge union all select 'match_review', count(*)::int from match_review
    union all select 'segment', count(*)::int from segment union all select 'contact_profile (view)', count(*)::int from contact_profile`;
  const n = Object.fromEntries(counts.map((c) => [c.t, c.n]));
  return (
    <div className="space-y-4">
      <H1 sub="What Marea needs to remember, what each thing is, and how they connect. Same shape as the padel-club example in the brief, with the nouns of a surf school, plus one table it needed: contact_identifier, because one surfer can have two emails.">Data model</H1>
      <Card><pre className="text-[11px] leading-tight overflow-x-auto font-mono">{DIAGRAM}</pre></Card>
      <Card title="How they connect, in words">
        <ul className="text-sm list-disc pl-5 space-y-1">
          <li>One contact has many interactions, many consent events and many identifiers. Each of those belongs to exactly one contact.</li>
          <li>One contact has many source links. One source row resolves to at most one contact (unique on source_name + source_row_id).</li>
          <li>The source tables never point at a contact directly. They are joined only through the link table, because the join is a decision and decisions get recorded.</li>
          <li>A merged contact is never deleted: merged_into points at the survivor, so an old id still resolves.</li>
          <li>A segment points at no contact at all: it is a rule that is evaluated against contact_profile every time it is opened.</li>
        </ul>
      </Card>
      <Card title="Tables">
        <Table head={["Table", "One row is", "Important fields", "Rows now"]}>
          {TABLES.map(([t, one, f]) => (
            <tr key={t}><td className="py-1.5 pr-3 font-mono text-xs">{t}</td><td className="py-1.5 pr-3">{one}</td><td className="py-1.5 pr-3 text-xs text-stone-600">{f}</td><td className="py-1.5 pr-3 tabular-nums">{fmtInt(n[t])}</td></tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
