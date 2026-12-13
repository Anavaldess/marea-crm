import { db, inOrder } from "@/lib/db";
import { loadSources } from "@/lib/load";
import { runResolution } from "@/lib/resolve";
import { Card, H1, Sql, Table, fmtDateTime } from "@/components/ui";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Setup page: load the CSVs and run identity resolution. Protected by ADMIN_TOKEN so visitors cannot trigger it. */
async function run(formData: FormData) {
  "use server";
  const token = String(formData.get("token") ?? "");
  let msg: string;
  if (!process.env.ADMIN_TOKEN || token !== process.env.ADMIN_TOKEN) msg = "error: wrong admin token";
  else {
    try {
      const sql = db();
      if (formData.get("action") === "load") msg = "ok: " + JSON.stringify(await loadSources(sql));
      else { const c = await runResolution(sql); msg = `ok: resolution run ${c.run_id} processed ${c.rows_in} rows`; }
    } catch (e) {
      msg = "error: " + (e instanceof Error ? e.message : String(e));
    }
  }
  revalidatePath("/admin");
  redirect(`/admin?msg=${encodeURIComponent(msg.slice(0, 300))}`);
}

export default async function Admin({ searchParams }: PageProps<"/admin">) {
  const { msg } = await searchParams;
  const sql = db();
  const [src, runs] = await inOrder([
    sql`select 'app' as source, count(*)::int as n from source_app union all select 'shop', count(*)::int from source_shop union all select 'courses', count(*)::int from source_courses`,
    sql`select * from resolution_run order by run_id desc limit 10`,
  ]);
  return (
    <div className="space-y-4">
      <H1 sub="Setup only. Step 1 loads the three CSV files from /data into the raw source tables, untouched. Step 2 runs identity resolution. Both are idempotent: running them again changes nothing.">Admin</H1>
      {typeof msg === "string" && (
        <div className={`rounded-lg border p-3 text-sm ${msg.startsWith("ok") ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50"}`}>{msg}</div>
      )}
      <Card title="Raw source tables">
        <ul className="text-sm">{src.map((s) => <li key={s.source}>{s.source}: {s.n} rows</li>)}</ul>
      </Card>
      <Card title="Run">
        <form action={run} className="flex flex-wrap gap-2 items-center">
          <input name="token" type="password" placeholder="Admin token" className="border border-stone-300 rounded px-2 py-1.5 bg-white" required />
          <button name="action" value="load" className="rounded bg-stone-900 text-white px-3 py-1.5 text-sm">1 · Load CSVs</button>
          <button name="action" value="resolve" className="rounded bg-sky-700 text-white px-3 py-1.5 text-sm">2 · Run identity resolution</button>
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
