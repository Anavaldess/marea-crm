import Link from "next/link";
import { db, inOrder } from "@/lib/db";
import { passCounts } from "@/lib/quality";
import { Card, H1, Table, fmtInt } from "@/components/ui";

export const dynamic = "force-dynamic";

export default async function Identity() {
  const sql = db();
  const p = await passCounts(sql);
  const [merges, reviews] = await inOrder([
    sql`select m.*, s.first_name s_first, s.last_name s_last, s.email_norm s_email, l.first_name l_first, l.last_name l_last, l.email_norm l_email,
               s.birth_date s_birth, l.birth_date l_birth
        from contact_merge m join contact s on s.contact_id = m.survivor_id join contact l on l.contact_id = m.loser_id order by m.merge_id`,
    sql`select r.*, a.first_name a_first, a.last_name a_last, a.email_norm a_email, a.phone_norm a_phone,
               b.first_name b_first, b.last_name b_last, b.email_norm b_email, b.phone_norm b_phone, a.birth_date
        from match_review r join contact a on a.contact_id = r.contact_id_a join contact b on b.contact_id = r.contact_id_b
        where r.status = 'pending' order by r.review_id`,
  ]);
  const passes = [
    ["1", "Same normalised email", "High: link automatically", `${fmtInt(p.p1_rows)} rows (${fmtInt(p.p1_new)} of them created a new contact: the first time an email was seen)`],
    ["2", "No usable email → same normalised phone, or same beach-hut loyalty card", "High: link automatically", `${fmtInt(p.p2_rows)} rows (${fmtInt(p.p2_phone)} on phone, ${fmtInt(p.p2_card)} on card)`],
    ["3", "Same phone on two contacts with different emails", "Medium: merge into the older id, and flag", `${fmtInt(p.p3_merges)} contacts merged (${fmtInt(p.p3_rows)} rows moved)`],
    ["4", "Same first name + first surname + same birth date, nothing else in common", "Low: do NOT merge, queue for a human", `${fmtInt(p.p4_pending)} pairs waiting`],
    ["5", "Nothing matched", "Becomes its own contact, and is counted", `${fmtInt(p.p5_rows)} rows`],
  ];
  const differs = (a?: string, b?: string) => a && b && a.toLowerCase() !== b.toLowerCase();

  return (
    <div className="space-y-4">
      <H1 sub="When are two rows the same person? This is the rule, written down. It runs in passes, strongest signal first, and a row resolved by an earlier pass is never reconsidered.">
        Identity rule
      </H1>
      <Card title="The five passes">
        <Table head={["Pass", "Rule", "Confidence → action", "Result"]}>
          {passes.map(([n, rule, action, res]) => (
            <tr key={n}><td className="py-2 pr-3 font-semibold">{n}</td><td className="py-2 pr-3">{rule}</td><td className="py-2 pr-3">{action}</td><td className="py-2 pr-3 tabular-nums">{res}</td></tr>
          ))}
        </Table>
        <div className="text-sm text-stone-600 mt-4 space-y-2 max-w-4xl">
          <p><b>The identifier.</b> Every person gets a <code>contact_id</code> minted by the CRM the first time they appear. Email, phone, loyalty card and app user id are <i>matching keys</i> stored in <code>contact_identifier</code>; none of them is the primary key, because people change emails, share phones and have more than one of each.</p>
          <p><b>Normalisation before matching.</b> Emails are trimmed and lowercased; for Gmail only, dots and +tags are removed (Google delivers them to the same inbox). Phones become <code>+34XXXXXXXXX</code>. Names are compared without accents, case or extra spaces. Anything unparseable becomes null, never a guess.</p>
          <p><b>Why pass 3 is flagged.</b> Twelve surfers made a second booking-app account with a new email and the same phone: those merges are right. But a phone can also be shared by a family (teenagers booking lessons with a parent&apos;s mobile). The list below shows every pass-3 merge with both names side by side so a human can undo the wrong ones.</p>
          <p><b>Why pass 4 never merges.</b> Two people can share a name and a birthday; automatic fuzzy merging on names destroys data you cannot get back. So same-name-same-birthday pairs go to a queue.</p>
          <p><b>Merges are reversible.</b> The losing id is kept with <code>merged_into</code> pointing at the survivor, every link keeps its <code>original_contact_id</code>, and <code>contact_merge</code> records why. Running the routine twice creates nothing: it only looks at source rows that have no link yet.</p>
        </div>
      </Card>

      <Card title={<>Pass 3 · flagged merges <span className="text-stone-400 font-normal">· {merges.length}</span></>}>
        <Table head={["Survivor", "Merged (dead id)", "Shared phone", "Check"]}>
          {merges.map((m) => (
            <tr key={m.merge_id}>
              <td className="py-1.5 pr-3"><Link className="text-sky-700 underline" href={`/contacts/${m.survivor_id}`}>#{m.survivor_id}</Link> {m.s_first} {m.s_last} <span className="text-stone-500 text-xs">{m.s_email}</span></td>
              <td className="py-1.5 pr-3"><Link className="text-sky-700 underline" href={`/contacts/${m.loser_id}`}>#{m.loser_id}</Link> {m.l_first} {m.l_last} <span className="text-stone-500 text-xs">{m.l_email}</span></td>
              <td className="py-1.5 pr-3 tabular-nums text-xs">{m.shared_value}</td>
              <td className="py-1.5 pr-3 text-xs">
                {differs(m.s_first, m.l_first) || (m.s_birth && m.l_birth && String(m.s_birth) !== String(m.l_birth))
                  ? <span className="rounded bg-red-50 text-red-800 ring-1 ring-red-200 px-1.5 py-0.5">different name or birth date: likely family, undo</span>
                  : <span className="rounded bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200 px-1.5 py-0.5">same name: second account</span>}
              </td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title={<>Pass 4 · review queue <span className="text-stone-400 font-normal">· {reviews.length} pending</span></>}>
        <Table head={["Contact A", "Contact B", "Born", "Why queued"]}>
          {reviews.map((r) => (
            <tr key={r.review_id}>
              <td className="py-1.5 pr-3"><Link className="text-sky-700 underline" href={`/contacts/${r.contact_id_a}`}>#{r.contact_id_a}</Link> {r.a_first} {r.a_last}<div className="text-xs text-stone-500">{r.a_email} · {r.a_phone}</div></td>
              <td className="py-1.5 pr-3"><Link className="text-sky-700 underline" href={`/contacts/${r.contact_id_b}`}>#{r.contact_id_b}</Link> {r.b_first} {r.b_last}<div className="text-xs text-stone-500">{r.b_email} · {r.b_phone}</div></td>
              <td className="py-1.5 pr-3 text-xs whitespace-nowrap">{r.birth_date ? new Date(r.birth_date).toISOString().slice(0, 10) : ""}</td>
              <td className="py-1.5 pr-3 text-xs">{r.reason}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}
