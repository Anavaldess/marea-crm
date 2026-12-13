import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { countSegment, describe, previewSegment, DAYS, type SegmentDef } from "@/lib/segments";
import { Card, H1, Stage, Sql, Table, fmtEur, fmtInt } from "@/components/ui";
import Builder from "../builder";

export const dynamic = "force-dynamic";

export default async function SegmentPage({ params }: PageProps<"/segments/[id]">) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id)) notFound();
  const sql = db();
  const [s] = await sql`select * from segment where segment_id = ${id}`;
  if (!s) notFound();
  const def = s.definition as SegmentDef;
  const [c, rows] = await Promise.all([countSegment(sql, def), previewSegment(sql, def, 25)]);

  return (
    <div className="space-y-4">
      <div className="text-sm"><Link href="/segments" className="text-stone-500 underline">← Segments</Link></div>
      <H1 sub={s.purpose}>{s.name}</H1>
      <div className="grid md:grid-cols-3 gap-4">
        <Card title="Audience right now">
          <div className="text-4xl font-semibold tabular-nums">{fmtInt(c.audience)}</div>
          {c.control > 0 && <p className="text-sm text-stone-600">+ {fmtInt(c.control)} held out as control group</p>}
          <p className="text-xs text-stone-500 mt-2">Re-computed now from the saved rule. If the data changed since it was saved, this number changed too.</p>
          <a href={`/segments/${id}/export`} className="mt-3 inline-block rounded bg-stone-900 text-white px-3 py-1.5 text-sm">Download CSV ({fmtInt(c.audience)} rows)</a>
          <p className="text-xs text-stone-500 mt-2">Columns: contact_id, first_name, {def.channel === "email" ? "email" : "phone"}. Nothing else leaves the CRM.</p>
        </Card>
        <Card title="Rule" className="md:col-span-2">
          <ul className="text-sm list-disc pl-5 space-y-0.5">{describe(def).map((r) => <li key={r} className={r.startsWith("ALWAYS") ? "font-semibold" : ""}>{r}</li>)}</ul>
          <details className="mt-2 text-sm"><summary className="cursor-pointer text-stone-500">Stored definition (JSON)</summary><Sql>{JSON.stringify(def, null, 2)}</Sql></details>
        </Card>
      </div>
      <Card title={<>Preview <span className="text-stone-400 font-normal">· first {rows.length}</span></>}>
        <Table head={["ID", "Name", "Stage", "Days since purchase", "Visits", "12m spend", "Bono left", "Usual day", "Group"]}>
          {rows.map((r) => (
            <tr key={r.contact_id}>
              <td className="py-1.5 pr-3"><Link className="text-orange-700 underline" href={`/contacts/${r.contact_id}`}>{r.contact_id}</Link></td>
              <td className="py-1.5 pr-3">{r.first_name} {r.last_name}</td>
              <td className="py-1.5 pr-3"><Stage stage={r.lifecycle_stage} /></td>
              <td className="py-1.5 pr-3 tabular-nums">{r.days_since_last_purchase ?? "—"}</td>
              <td className="py-1.5 pr-3 tabular-nums">{r.visits_total}</td>
              <td className="py-1.5 pr-3 tabular-nums">{fmtEur(r.spend_12m)}</td>
              <td className="py-1.5 pr-3 tabular-nums">{r.bono_sessions_left}</td>
              <td className="py-1.5 pr-3">{r.preferred_isodow ? DAYS[r.preferred_isodow] : "—"}</td>
              <td className="py-1.5 pr-3 text-xs">{r.in_control ? "control" : "treatment"}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card title="Edit this segment">
        <Builder initial={def} id={id} initialName={s.name} initialPurpose={s.purpose ?? ""} />
      </Card>
    </div>
  );
}
