/**
 * Compares the CRM's identity resolution with the generator's ground truth.
 * The ground truth exists only because the data is synthetic: in real life you never get this file.
 *   npm run check:truth
 */
import { readFileSync } from "node:fs";
import { db } from "../lib/db";

const truth = JSON.parse(readFileSync("data/ground_truth.json", "utf8")) as {
  people: { pid: string; name: string; archetype: string; defects: string[] }[];
  rows: { source: string; row: number; person: string }[];
};
const sql = db();
(async () => {
  const links = await sql`select source_name, source_row_id, contact_id from contact_source_link`;
  const contactOf = new Map(links.map(l => [`${l.source_name}:${l.source_row_id}`, Number(l.contact_id)]));
  const personOf = new Map(truth.rows.map(r => [`${r.source}:${r.row}`, r.person]));
  const byContact = new Map<number, Set<string>>(), byPerson = new Map<string, Set<number>>();
  let unlinked = 0;
  for (const [k, pid] of personOf) {
    const cid = contactOf.get(k);
    if (cid == null) { unlinked++; continue; }
    (byContact.get(cid) ?? byContact.set(cid, new Set()).get(cid)!).add(pid);
    (byPerson.get(pid) ?? byPerson.set(pid, new Set()).get(pid)!).add(cid);
  }
  const info = new Map(truth.people.map(p => [p.pid, p]));
  const over = [...byContact].filter(([, s]) => s.size > 1);
  const split = [...byPerson].filter(([, s]) => s.size > 1);
  const [{ live }] = await sql`select count(*)::int as live from contact where merged_into is null`;
  const reviewPairs = await sql`select contact_id_a, contact_id_b from match_review`;
  const rescuedByReview = split.filter(([, s]) => reviewPairs.some(r => s.has(Number(r.contact_id_a)) && s.has(Number(r.contact_id_b)))).length;
  console.log(`source rows: ${personOf.size}, linked: ${personOf.size - unlinked}`);
  console.log(`true people in the sources: ${byPerson.size}`);
  console.log(`live contacts in the CRM:   ${live}`);
  console.log(`contacts that wrongly join 2+ real people (over-merge): ${over.length}`);
  for (const [cid, s] of over) console.log(`   contact ${cid}: ${[...s].map(p => `${info.get(p)!.name} [${info.get(p)!.defects.join(",")}]`).join("  +  ")}`);
  console.log(`real people split over 2+ contacts (under-merge): ${split.length}  (of which ${rescuedByReview} are sitting in the review queue)`);
  const reasons: Record<string, number> = {};
  for (const [pid] of split) { const d = info.get(pid)!.defects.join(",") || "(no injected defect)"; reasons[d] = (reasons[d] ?? 0) + 1; }
  for (const [d, n] of Object.entries(reasons)) console.log(`   ${n} × ${d}`);
  await sql.end();
})();
