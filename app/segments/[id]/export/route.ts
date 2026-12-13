import { db } from "@/lib/db";
import { exportRows, type SegmentDef } from "@/lib/segments";

export const dynamic = "force-dynamic";

/** CSV of the segment as it is NOW, minimum fields only, control group excluded. */
export async function GET(_req: Request, ctx: RouteContext<"/segments/[id]/export">) {
  const { id } = await ctx.params;
  const sql = db();
  const [s] = await sql`select * from segment where segment_id = ${Number(id) || 0}`;
  if (!s) return new Response("Not found", { status: 404 });
  const def = s.definition as SegmentDef;
  const rows = await exportRows(sql, def);
  const col = def.channel === "email" ? "email" : "phone";
  const esc = (v: unknown) => { const t = v == null ? "" : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const body = [`contact_id,first_name,${col}`, ...rows.map((r) => [r.contact_id, r.first_name, r.address].map(esc).join(","))].join("\n") + "\n";
  const file = `${s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response(body, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${file}"` } });
}
