import Link from "next/link";
import { db } from "@/lib/db";
import { passCounts, qualityNumbers } from "@/lib/quality";
import { Card, H1, Stat, fmtInt, fmtPct } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Home() {
  const sql = db();
  const [p, q, [asof], stages, [cafe]] = await Promise.all([
    passCounts(sql),
    qualityNumbers(sql),
    sql`select value from crm_settings where key = 'as_of_date'`,
    sql`select lifecycle_stage, count(*)::int as n from contact_profile group by 1 order by array_position(array['prospect','new','regular','lapsed'], lifecycle_stage)`,
    sql`select count(*) filter (where cafe_purchases > 0 and visits_total = 0)::int as never, count(*) filter (where cafe_purchases > 0)::int as all from contact_profile`,
  ]);
  const dup = q.find((x) => x.key === "duplicates")!;
  const consent = q.find((x) => x.key === "consent")!;

  return (
    <div className="space-y-6">
      <H1 sub="A small CRM for a (fictional) bouldering gym in Madrid: one record per climber, built from three systems that each think they know who the customer is.">
        Bloque Boulder Club
      </H1>

      <Card title="Why Bloque needs a single source of truth">
        <p className="leading-relaxed text-stone-700 max-w-4xl">
          Bloque&apos;s customers come back every week, but each visit leaves a trace in a different system. The climbing app knows
          who scans in, who buys a 10-session bono and who pays the monthly fee; the café and gear till knows a loyalty-card number
          and, sometimes, a phone; the website knows who booked an intro course, a free trial class or a kid&apos;s birthday party.
          None of them share an identifier, so the gym believes it has <b>{fmtInt(dup.denominator)}</b> customers when it has{" "}
          <b>{fmtInt(p.live)}</b> people. Today it cannot remind a climber that their bono is about to run out, cannot tell whether
          the intro course turns beginners into regulars, cannot see that {fmtInt(cafe.never)} of the {fmtInt(cafe.all)} people who buy coffee or food at the café have never climbed, and cannot say
          which of those people it is legally allowed to email: the app&apos;s opt-out and the course form&apos;s newsletter box
          live in different places. Without one record per person, every campaign is a guess and every count is inflated.
        </p>
      </Card>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Stat label="Source rows" value={fmtInt(p.rows_total)} sub="app events, café tickets, web forms" />
        <Stat label="People (live contacts)" value={fmtInt(p.live)} sub={`${fmtInt(p.dead)} ids merged into others`} />
        <Stat label="Duplicate records removed" value={fmtInt(dup.figure)} sub={`${fmtPct(dup.pct)} of ${fmtInt(dup.denominator)} records`} />
        <Stat label="Can be contacted" value={fmtInt(consent.figure)} sub={`${fmtPct(consent.pct)} have consent`} />
      </div>

      <Card title="Identity resolution in one sentence">
        <p className="text-stone-700">
          Of <b>{fmtInt(p.rows_total)}</b> source rows, <b>{fmtInt(p.p1_rows)}</b> resolved on email,{" "}
          <b>{fmtInt(p.p2_rows)}</b> on phone or loyalty card ({fmtInt(p.p2_phone)} phone, {fmtInt(p.p2_card)} card),{" "}
          <b>{fmtInt(p.p3_merges)}</b> contacts were merged because they shared a phone with different emails (flagged, {fmtInt(p.p3_rows)} rows),{" "}
          <b>{fmtInt(p.p4_pending)}</b> pairs wait in the review queue, and <b>{fmtInt(p.p5_rows)}</b> rows matched nothing and became their own contact.{" "}
          <Link className="text-orange-700 underline" href="/identity">See the rule →</Link>
        </p>
      </Card>

      <div className="grid md:grid-cols-2 gap-3">
        <Card title="Lifecycle (derived, never typed)">
          <ul className="space-y-1 text-sm">
            {stages.map((s) => (
              <li key={s.lifecycle_stage} className="flex justify-between">
                <span className="capitalize">{s.lifecycle_stage}</span>
                <span className="tabular-nums">{fmtInt(s.n)} <span className="text-stone-500">({fmtPct((100 * s.n) / p.live)})</span></span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-stone-500 mt-3">
            Prospect: known but never paid. New: first purchase in the last 60 days. Regular: paid in the last 90 days. Lapsed: nothing for 90+ days.
            Measured against the snapshot date {asof.value}.
          </p>
        </Card>
        <Card title="Where to look">
          <ul className="text-sm space-y-2">
            <li><Link className="text-orange-700 underline" href="/contacts">Contacts</Link>: search anyone; open one to see all three sources on one timeline.</li>
            <li><Link className="text-orange-700 underline" href="/segments">Segments</Link>: audiences as rules with a live count, saved as definitions, exported as minimal CSV.</li>
            <li><Link className="text-orange-700 underline" href="/quality">Data quality</Link>: six numbers, each with its denominator and its SQL.</li>
            <li><Link className="text-orange-700 underline" href="/identity">Identity rule</Link>: the five passes, the flagged merges and the review queue.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
