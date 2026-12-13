import type { Sql } from "./db";

/**
 * A segment is a RULE, stored as JSON. Opening it re-runs it, so the count is always live.
 *
 * Consent is NOT a criterion. Every query built here ends with the reachability filter for the
 * chosen channel (consent granted AND a usable address). The interface has no way to switch it off.
 */
export interface SegmentDef {
  channel: "email" | "whatsapp";
  lifecycle?: string[];
  lastPurchaseWithinDays?: number;
  lastPurchaseOlderThanDays?: number;
  climbingVisitsMin?: number;
  climbingVisitsMax?: number;
  firstVisitOlderThanDays?: number;
  firstVisitWithinDays?: number;
  minSpend12m?: number;
  topDecileOnly?: boolean;
  bonoSessionsLeftMax?: number;     // only bono buyers
  boughtCategory?: string;
  neverBoughtCategory?: string;
  acquiredVia?: "app" | "cafe" | "courses";
  preferredDay?: number;            // 1 = Monday … 7 = Sunday
  consentOlderThanDays?: number;    // for re-permission
  excludeMembers?: boolean;
  controlGroupPct?: number;         // 0–50: a deterministic slice held out to measure the effect
}

export const CATEGORIES = ["climbing", "coffee", "food", "gear", "rental", "course", "party"] as const;
export const LIFECYCLE = ["prospect", "new", "regular", "lapsed"] as const;
export const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const num = (v: unknown) => (v === "" || v == null || Number.isNaN(Number(v)) ? undefined : Number(v));

/** Accepts anything (form/JSON) and returns a clean definition. */
export function cleanDef(raw: Record<string, unknown>): SegmentDef {
  const d: SegmentDef = { channel: raw.channel === "whatsapp" ? "whatsapp" : "email" };
  const lc = Array.isArray(raw.lifecycle) ? raw.lifecycle.filter((x): x is string => LIFECYCLE.includes(x as never)) : [];
  if (lc.length) d.lifecycle = lc;
  for (const k of ["lastPurchaseWithinDays", "lastPurchaseOlderThanDays", "climbingVisitsMin", "climbingVisitsMax", "firstVisitOlderThanDays",
    "firstVisitWithinDays", "minSpend12m", "bonoSessionsLeftMax", "preferredDay", "consentOlderThanDays", "controlGroupPct"] as const) {
    const v = num(raw[k]); if (v !== undefined && v >= 0) (d as unknown as Record<string, number>)[k] = v;
  }
  if (d.controlGroupPct !== undefined) d.controlGroupPct = Math.min(50, Math.round(d.controlGroupPct));
  if (raw.topDecileOnly === true || raw.topDecileOnly === "on") d.topDecileOnly = true;
  if (raw.excludeMembers === true || raw.excludeMembers === "on") d.excludeMembers = true;
  if (CATEGORIES.includes(raw.boughtCategory as never)) d.boughtCategory = raw.boughtCategory as string;
  if (CATEGORIES.includes(raw.neverBoughtCategory as never)) d.neverBoughtCategory = raw.neverBoughtCategory as string;
  if (["app", "cafe", "courses"].includes(raw.acquiredVia as string)) d.acquiredVia = raw.acquiredVia as SegmentDef["acquiredVia"];
  return d;
}

/** Human-readable rule, shown next to every count. */
export function describe(d: SegmentDef): string[] {
  const out: string[] = [];
  if (d.lifecycle?.length) out.push(`lifecycle is ${d.lifecycle.join(" or ")}`);
  if (d.lastPurchaseWithinDays != null) out.push(`last purchase within ${d.lastPurchaseWithinDays} days`);
  if (d.lastPurchaseOlderThanDays != null) out.push(`last purchase more than ${d.lastPurchaseOlderThanDays} days ago`);
  if (d.climbingVisitsMin != null) out.push(`at least ${d.climbingVisitsMin} climbing visits`);
  if (d.climbingVisitsMax != null) out.push(`at most ${d.climbingVisitsMax} climbing visits`);
  if (d.firstVisitOlderThanDays != null) out.push(`first visit more than ${d.firstVisitOlderThanDays} days ago`);
  if (d.firstVisitWithinDays != null) out.push(`first visit within the last ${d.firstVisitWithinDays} days`);
  if (d.minSpend12m != null) out.push(`spent at least €${d.minSpend12m} in 12 months`);
  if (d.topDecileOnly) out.push(`top 10% by 12-month spend`);
  if (d.bonoSessionsLeftMax != null) out.push(`bono buyer with ${d.bonoSessionsLeftMax} or fewer sessions left`);
  if (d.boughtCategory) out.push(`has bought ${d.boughtCategory}`);
  if (d.neverBoughtCategory) out.push(`has never bought ${d.neverBoughtCategory}`);
  if (d.acquiredVia) out.push(`first known through ${d.acquiredVia}`);
  if (d.preferredDay) out.push(`usually climbs on ${DAYS[d.preferredDay]}`);
  if (d.consentOlderThanDays != null) out.push(`consent given more than ${d.consentOlderThanDays} days ago`);
  if (d.excludeMembers) out.push(`is not an active member`);
  out.push(`ALWAYS: consented and reachable on ${d.channel} (not optional)`);
  if (d.controlGroupPct) out.push(`${d.controlGroupPct}% held out as control group`);
  return out;
}

/** WHERE clause for a definition. The consent/reachability filter is appended last, unconditionally. */
function where(sql: Sql, d: SegmentDef) {
  const f = [sql`true`];
  if (d.lifecycle?.length) f.push(sql`p.lifecycle_stage in ${sql(d.lifecycle)}`);
  if (d.lastPurchaseWithinDays != null) f.push(sql`p.days_since_last_purchase <= ${d.lastPurchaseWithinDays}`);
  if (d.lastPurchaseOlderThanDays != null) f.push(sql`p.days_since_last_purchase > ${d.lastPurchaseOlderThanDays}`);
  if (d.climbingVisitsMin != null) f.push(sql`p.visits_total >= ${d.climbingVisitsMin}`);
  if (d.climbingVisitsMax != null) f.push(sql`p.visits_total <= ${d.climbingVisitsMax}`);
  if (d.firstVisitOlderThanDays != null) f.push(sql`p.days_since_first_visit > ${d.firstVisitOlderThanDays}`);
  if (d.firstVisitWithinDays != null) f.push(sql`p.days_since_first_visit <= ${d.firstVisitWithinDays}`);
  if (d.minSpend12m != null) f.push(sql`p.spend_12m >= ${d.minSpend12m}`);
  if (d.topDecileOnly) f.push(sql`p.value_decile = 1`);
  if (d.bonoSessionsLeftMax != null) f.push(sql`p.bono_buyer and p.bono_sessions_left <= ${d.bonoSessionsLeftMax}`);
  if (d.boughtCategory) f.push(sql`exists (select 1 from interaction i where i.contact_id = p.contact_id and i.category = ${d.boughtCategory})`);
  if (d.neverBoughtCategory) f.push(sql`not exists (select 1 from interaction i where i.contact_id = p.contact_id and i.category = ${d.neverBoughtCategory})`);
  if (d.acquiredVia) f.push(sql`p.acquired_via = ${d.acquiredVia}`);
  if (d.preferredDay) f.push(sql`p.preferred_isodow = ${d.preferredDay}`);
  if (d.excludeMembers) f.push(sql`not p.is_member`);
  if (d.consentOlderThanDays != null)
    f.push(d.channel === "email"
      ? sql`p.consent_email_date < (select value::date from crm_settings where key = 'as_of_date') - ${d.consentOlderThanDays}::int`
      : sql`p.consent_whatsapp_date < (select value::date from crm_settings where key = 'as_of_date') - ${d.consentOlderThanDays}::int`);
  // ---- the floor every audience stands on: consent + a usable address on the channel. Not a UI option.
  f.push(d.channel === "email" ? sql`p.reachable_email` : sql`p.reachable_whatsapp`);
  return f.reduce((acc, x) => sql`${acc} and ${x}`);
}

/** Deterministic control group: same contacts every time, so treated vs control can be compared later. */
const control = (sql: Sql, d: SegmentDef) =>
  d.controlGroupPct ? sql`(abs(hashtext('bloque-' || p.contact_id::text)) % 100) < ${d.controlGroupPct}` : sql`false`;

export async function countSegment(sql: Sql, d: SegmentDef) {
  const [r] = await sql`
    select count(*)::int as total, count(*) filter (where ${control(sql, d)})::int as control
    from contact_profile p where ${where(sql, d)}`;
  return { total: r.total as number, control: r.control as number, audience: (r.total - r.control) as number };
}

export async function previewSegment(sql: Sql, d: SegmentDef, limit = 25) {
  return sql`
    select p.contact_id, p.first_name, p.last_name, p.lifecycle_stage, p.days_since_last_purchase, p.visits_total,
           p.spend_12m, p.bono_sessions_left, p.preferred_isodow, ${control(sql, d)} as in_control
    from contact_profile p where ${where(sql, d)}
    order by p.contact_id limit ${limit}`;
}

/** Export: only what a campaign needs. No birth date, no city, no spend, no history. Control group excluded. */
export async function exportRows(sql: Sql, d: SegmentDef) {
  return sql`
    select p.contact_id, p.first_name,
           ${d.channel === "email" ? sql`p.email_norm` : sql`p.phone_norm`} as address
    from contact_profile p where ${where(sql, d)} and not ${control(sql, d)}
    order by p.contact_id`;
}
