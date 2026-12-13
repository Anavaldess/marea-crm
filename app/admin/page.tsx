import { db } from "@/lib/db";
import { loadSources } from "@/lib/load";
import { runResolution } from "@/lib/resolve";
import { Card, H1, Sql, Table, fmtDateTime } from "@/components/ui";
import { revalidatePath } from "next/cache";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Setup page: load the CSVs and run identity resolution. Protected by ADMIN_TOKEN so visitors cannot trigger it. */
async function run(formData: FormData) {
  "use server";
  const token = String(formData.get("token") ?? "");
  if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) throw new Error("Wrong admin token");
  const sql = db();
  if (formData.get("action") === "load") await loadSources(sql);
  else await runResolution(sql);
  revalidatePath("/admin");
}

export default async function Admin() {
  const sql = db();
  const [src, runs] = await Promise.all([
    sql`select 'app' as source, count(*)::int as n from source_app union all select 'cafe', count(*)::int from source_cafe union all select 'courses', count(*)::int from source_courses`,
    sql`select * from resolution_run order by run_id desc limit 10`,
  ]);
  return (
    <div className="space-y-4">
      <H1 sub="Setup only. Step 1 loads the three CSV files from /data into the raw source tables, untouched. Step 2 runs identity resolution. Both are idempotent: running them again changes nothing.">Admin</H1>
      <Card title="Raw source tables">
        <ul className="text-sm">{src.map((s) => <li key={s.source}>{s.source}: {s.n} rows</li>)}</ul>
      </Card>
      <Card title="Run">
        <form action={run} className="flex flex-wrap gap-2 items-center">
          <input name="token" type="password" placeholder="Admin token" className="border border-stone-300 rounded px-2 py-1.5 bg-white" required />
          <button name="action" value="load" className="rounded bg-stone-900 text-white px-3 py-1.5 text-sm">1 · Load CSVs</button>
          <button name="action" value="resolve" className="rounded bg-orange-600 text-white px-3 py-1.5 text-sm">2 · Run identity resolution</button>
        </form>
      </Card>
      <Card title="Resolution runs">
        <Table head={["Run", "When", "Rows in", "Counts"]}>
          {runs.map((r) => (
            <tr key={r.run_id}>
              <td className="py-1.5 pr-3">{r.run_id}</td>
              <td className="py-1.5 pr-3 whitespace-nowrap">{fmtDateTime(r.started_at)}</td>
              <td className="py-1.5 pr-3">{r.rows_in}</td>
              <td className="py-1.5 pr-3"><details><summary className="cursor-pointer text-xs text-stone-500">show</summary><Sql>{JSON.stringify(r.counts, null, 2)}</Sql></details></td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
