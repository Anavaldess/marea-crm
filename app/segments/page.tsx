import Link from "next/link";
import { db } from "@/lib/db";
import { countSegment, describe, type SegmentDef } from "@/lib/segments";
import { Card, H1, Table, fmtDate, fmtInt } from "@/components/ui";
import Builder from "./builder";

export const dynamic = "force-dynamic";

export default async function Segments() {
  const sql = db();
  const segs = await sql`select * from segment order by segment_id`;
  const counts: Awaited<ReturnType<typeof countSegment>>[] = [];
  for (const s of segs) counts.push(await countSegment(sql, s.definition as SegmentDef));
  return (
    <div className="space-y-4">
      <H1 sub="A segment is a rule, not a list. Saving one stores its criteria as JSON; opening it re-runs the rule, so the count is always today's. Non-consented contacts are filtered out at the bottom of every query: there is no box to include them.">
        Segments
      </H1>
      <Card title="Saved segments (live counts)">
        <Table head={["Segment", "Rule", "Audience", "Control", "Updated"]}>
          {segs.map((s, i) => (
            <tr key={s.segment_id}>
              <td className="py-2 pr-3"><Link className="text-sky-700 underline font-medium" href={`/segments/${s.segment_id}`}>{s.name}</Link></td>
              <td className="py-2 pr-3 text-xs text-stone-600">{describe(s.definition as SegmentDef).join(" · ")}</td>
              <td className="py-2 pr-3 tabular-nums font-semibold">{fmtInt(counts[i].audience)}</td>
              <td className="py-2 pr-3 tabular-nums text-stone-500">{counts[i].control ? fmtInt(counts[i].control) : "—"}</td>
              <td className="py-2 pr-3 text-xs whitespace-nowrap">{fmtDate(s.updated_at)}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Build a new segment">
        <Builder />
      </Card>
    </div>
  );
}
