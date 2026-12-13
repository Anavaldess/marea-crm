import { db, inOrder } from "@/lib/db";
import { qualityNumbers } from "@/lib/quality";
import { Card, H1, Sql, fmtInt, fmtPct } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Quality() {
  const sql = db();
  const nums = await qualityNumbers(sql);
  const [nulls] = await inOrder([
    sql`select counts->'nulls' as nulls, counts->'exact_duplicate_rows' as dups from resolution_run where rows_in > 0 order by run_id`,
  ]);
  const agg: Record<string, number> = {};
  let dups = 0;
  for (const r of nulls) { for (const [k, v] of Object.entries((r.nulls ?? {}) as Record<string, number>)) agg[k] = (agg[k] ?? 0) + v; dups += Number(r.dups ?? 0); }

  return (
    <div className="space-y-4">
      <H1 sub="Six numbers, each computed live from the database, each shown with its denominator and the exact SQL behind it.">Data quality</H1>
      <div className="grid md:grid-cols-2 gap-4">
        {nums.map((q) => (
          <Card key={q.key}>
            <div className="text-sm text-stone-500">{q.label}</div>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-semibold tabular-nums">{fmtInt(q.figure)}</span>
              <span className="text-stone-500">of {fmtInt(q.denominator)} {q.denomLabel}</span>
              <span className="ml-auto text-xl tabular-nums">{fmtPct(q.pct)}</span>
            </div>
            <div className="h-1.5 bg-stone-100 rounded mt-2"><div className="h-1.5 bg-sky-700 rounded" style={{ width: `${Math.min(100, q.pct)}%` }} /></div>
            <p className="text-sm text-stone-600 mt-2">{q.why}</p>
            <details className="mt-2 text-sm"><summary className="cursor-pointer text-stone-500">SQL</summary><Sql>{q.sql}</Sql></details>
          </Card>
        ))}
      </div>
      <Card title="Findings from normalisation">
        <p className="text-sm text-stone-600 mb-2">
          Values that came back <b>null</b> because they could not be parsed. The normaliser never guesses: an unusable value is reported here instead of being &quot;fixed&quot;.
        </p>
        <ul className="text-sm grid md:grid-cols-2 gap-x-6">
          {Object.entries(agg).sort().map(([k, v]) => (
            <li key={k} className="flex justify-between border-b border-stone-100 py-1"><span className="font-mono text-xs">{k}</span><span className="tabular-nums">{fmtInt(v)}</span></li>
          ))}
          <li className="flex justify-between border-b border-stone-100 py-1"><span className="font-mono text-xs">exact duplicate rows (counted once)</span><span className="tabular-nums">{fmtInt(dups)}</span></li>
        </ul>
        <p className="text-xs text-stone-500 mt-2">
          shop.phone is mostly unregistered loyalty cards (no phone was ever given); courses.email includes empty fields and values like &quot;no tengo&quot; or &quot;pepe@gmail&quot;; courses.name is phone numbers typed into the name field.
        </p>
      </Card>
    </div>
  );
}
