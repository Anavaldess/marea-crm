import Link from "next/link";
import { db, inOrder } from "@/lib/db";
import { normEmail, normPhone, normName } from "@/lib/normalize";
import { Consent, H1, Stage, Table, fmtDate, fmtEur, fmtInt } from "@/components/ui";

export const dynamic = "force-dynamic";
const PAGE = 25;

export default async function Contacts({ searchParams }: PageProps<"/contacts">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const stage = typeof sp.stage === "string" ? sp.stage : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const sql = db();

  // search goes through the same normalisation as the data: "MARÍA" finds "maria", "612 34 56 78" finds +34612345678
  const filters = [sql`true`];
  if (q) {
    const id = /^\d+$/.test(q) && q.length < 7 ? Number(q) : null;
    const e = normEmail(q), ph = normPhone(q), n = normName(q);
    filters.push(sql`(
      ${id != null ? sql`p.contact_id = ${id}` : sql`false`}
      or ${e ? sql`exists (select 1 from contact_identifier i where i.contact_id = p.contact_id and i.kind = 'email' and i.value_norm = ${e})` : sql`p.email_norm ilike ${"%" + q.toLowerCase() + "%"}`}
      or ${ph ? sql`exists (select 1 from contact_identifier i where i.contact_id = p.contact_id and i.kind = 'phone' and i.value_norm = ${ph})` : sql`false`}
      or ${n ? sql`lower(unaccent_simple(coalesce(p.first_name,'') || ' ' || coalesce(p.last_name,''))) like ${"%" + n + "%"}` : sql`false`}
    )`);
  }
  if (stage) filters.push(sql`p.lifecycle_stage = ${stage}`);
  const where = filters.reduce((a, b) => sql`${a} and ${b}`);

  const [[{ total }], rows] = await inOrder([
    sql`select count(*)::int as total from contact_profile p where ${where}`,
    sql`select p.*, (select count(*) from contact_source_link l where l.contact_id = p.contact_id)::int as source_rows,
               (select array_agg(distinct source_name) from contact_source_link l where l.contact_id = p.contact_id) as sources
        from contact_profile p where ${where} order by p.contact_id limit ${PAGE} offset ${(page - 1) * PAGE}`,
  ]);
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const link = (o: Record<string, string | number>) => {
    const u = new URLSearchParams({ ...(q && { q }), ...(stage && { stage }), page: String(page), ...Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)])) });
    return `/contacts?${u}`;
  };

  return (
    <div>
      <H1 sub="One row per person (merged ids are hidden, they live on as pointers). Consent is shown as a state: green = consented and reachable, amber = consented but no usable address, struck through = no consent.">
        Contacts <span className="text-stone-400 font-normal">· {fmtInt(total)}</span>
      </H1>
      <form className="flex flex-wrap gap-2 mb-4" action="/contacts">
        <input name="q" defaultValue={q} placeholder="Name, email, phone or contact id" className="border border-stone-300 rounded px-3 py-1.5 w-80 bg-white" />
        <select name="stage" defaultValue={stage} className="border border-stone-300 rounded px-2 py-1.5 bg-white">
          <option value="">All stages</option>
          {["prospect", "new", "regular", "lapsed"].map((s) => <option key={s}>{s}</option>)}
        </select>
        <button className="rounded bg-stone-900 text-white px-3 py-1.5 text-sm">Search</button>
        {(q || stage) && <Link href="/contacts" className="text-sm text-stone-500 self-center underline">clear</Link>}
      </form>
      <Table head={["ID", "Name", "Email", "Phone", "Stage", "Consent", "Last purchase", "12m spend", "Sources"]}>
        {rows.map((r) => (
          <tr key={r.contact_id} className="hover:bg-stone-50">
            <td className="py-2 pr-3 tabular-nums"><Link className="text-sky-700 underline" href={`/contacts/${r.contact_id}`}>{r.contact_id}</Link></td>
            <td className="py-2 pr-3"><Link href={`/contacts/${r.contact_id}`}>{[r.first_name, r.last_name].filter(Boolean).join(" ") || <span className="text-stone-400">(no name)</span>}</Link></td>
            <td className="py-2 pr-3 text-stone-600">{r.email_norm ?? <span className="text-stone-400">—</span>}</td>
            <td className="py-2 pr-3 text-stone-600 tabular-nums">{r.phone_norm ?? <span className="text-stone-400">—</span>}</td>
            <td className="py-2 pr-3"><Stage stage={r.lifecycle_stage} /></td>
            <td className="py-2 pr-3 space-x-1 whitespace-nowrap">
              <Consent channel="email" granted={r.consent_email} reachable={r.reachable_email} />
              <Consent channel="whatsapp" granted={r.consent_whatsapp} reachable={r.reachable_whatsapp} />
            </td>
            <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(r.last_purchase)}</td>
            <td className="py-2 pr-3 tabular-nums">{fmtEur(r.spend_12m)}</td>
            <td className="py-2 pr-3 text-xs text-stone-600 whitespace-nowrap">{(r.sources ?? []).join(" · ")} <span className="text-stone-400">({r.source_rows})</span></td>
          </tr>
        ))}
      </Table>
      <div className="flex items-center gap-3 mt-4 text-sm">
        {page > 1 && <Link className="underline" href={link({ page: page - 1 })}>← Previous</Link>}
        <span className="text-stone-500">Page {page} of {pages}</span>
        {page < pages && <Link className="underline" href={link({ page: page + 1 })}>Next →</Link>}
      </div>
    </div>
  );
}
