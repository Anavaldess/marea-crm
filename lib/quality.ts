import type { Sql } from "./db";

/**
 * The six data-quality numbers. Each one is a figure AND its denominator, and the exact SQL
 * behind it is shown on the page (and lives here, in the repository).
 */
export const QUALITY = [
  {
    key: "usable_email",
    label: "Contacts with a usable email",
    why: "Caps every email audience we will ever build.",
    sql: `select count(*) filter (where email_norm is not null) as figure,
       count(*) as denominator
from contact where merged_into is null`,
    denomLabel: "live contacts",
  },
  {
    key: "consent",
    label: "Contacts with marketing consent (email or WhatsApp)",
    why: "Caps it again, and legally this is the real ceiling. Latest consent event per channel wins; no event = no consent.",
    sql: `select count(*) filter (where consent_email or consent_whatsapp) as figure,
       count(*) as denominator
from contact_profile`,
    denomLabel: "live contacts",
  },
  {
    key: "duplicates",
    label: "Duplicate customer records found and merged",
    why: "What the CRM bought us on day one: each system counts its own 'customers' (booking-app accounts, beach-hut loyalty cards, form sign-ups); these are the records that turned out to be someone we already had.",
    sql: `with naive as (
  select (select count(distinct app_user_id) from source_app)
       + (select count(distinct card_number) from source_shop where trim(card_number) <> '')
       + (select count(distinct signup_id) from source_courses) as records
)
select naive.records - (select count(*) from contact where merged_into is null) as figure,
       naive.records as denominator
from naive`,
    denomLabel: "customer records across the three systems",
  },
  {
    key: "unresolved",
    label: "Source rows we could only resolve to themselves",
    why: "Rows with no email and a phone/card that matches no one else (pass 5), plus rows of contacts waiting in the review queue. What we still cannot connect, stated honestly.",
    sql: `select count(*) filter (where c.contact_id in (select contact_id from contact_source_link where match_pass = 5 and match_method = 'new_contact')
                         and c.email_norm is null
                      or c.contact_id in (select contact_id_a from match_review where status = 'pending'
                                          union select contact_id_b from match_review where status = 'pending')) as figure,
       count(*) as denominator
from contact_source_link l join contact c on c.contact_id = l.contact_id`,
    denomLabel: "source rows",
  },
  {
    key: "stale",
    label: "Contacts with no interaction in 24 months",
    why: "The stale base. (Our sources only start in January 2025, so nobody can be older than ~23 months yet.)",
    sql: `select count(*) filter (where last_interaction is null
           or last_interaction < (select value::date from crm_settings where key = 'as_of_date') - interval '24 months') as figure,
       count(*) as denominator
from contact_profile`,
    denomLabel: "live contacts",
  },
  {
    key: "unreachable",
    label: "Contacts reachable on no channel",
    why: "No consent, or consent but no usable address. We pay to store them and cannot talk to them.",
    sql: `select count(*) filter (where not reachable_email and not reachable_whatsapp) as figure,
       count(*) as denominator
from contact_profile`,
    denomLabel: "live contacts",
  },
] as const;

export async function qualityNumbers(sql: Sql) {
  return Promise.all(
    QUALITY.map(async (q) => {
      const [r] = await sql.unsafe(q.sql);
      const figure = Number(r.figure), denominator = Number(r.denominator);
      return { ...q, figure, denominator, pct: denominator ? (100 * figure) / denominator : 0 };
    }),
  );
}

/** Per-pass counts, computed from the link table itself (so they are always reproducible). */
export async function passCounts(sql: Sql) {
  const [r] = await sql`
    select
      count(*)::int                                                                      as rows_total,
      count(*) filter (where match_pass = 1)::int                                        as p1_rows,
      count(*) filter (where match_pass = 1 and match_method = 'new_contact')::int       as p1_new,
      count(*) filter (where match_pass = 2)::int                                        as p2_rows,
      count(*) filter (where match_pass = 2 and match_method = 'phone_exact')::int       as p2_phone,
      count(*) filter (where match_pass = 2 and match_method = 'card_exact')::int        as p2_card,
      count(*) filter (where flagged)::int                                               as p3_rows,
      count(*) filter (where match_pass = 5)::int                                        as p5_rows
    from contact_source_link`;
  const [m] = await sql`select count(*)::int as merges from contact_merge where match_pass = 3`;
  const [q] = await sql`select count(*)::int as pending from match_review where status = 'pending'`;
  const [c] = await sql`select count(*) filter (where merged_into is null)::int as live, count(*) filter (where merged_into is not null)::int as dead from contact`;
  return { ...r, p3_merges: m.merges, p4_pending: q.pending, live: c.live, dead: c.dead } as Record<string, number>;
}
