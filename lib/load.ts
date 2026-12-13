import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Sql } from "./db";

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes). Returns rows as objects, every value a string. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = ""; rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows.filter(r => r.length > 1 || r[0] !== "");
  return body.map(r => Object.fromEntries(header.map((h, i) => [h, r[i] ?? ""])));
}

export const SOURCES = {
  app: { table: "source_app", file: "app_events.csv" },
  cafe: { table: "source_cafe", file: "cafe_tickets.csv" },
  courses: { table: "source_courses", file: "course_signups.csv" },
} as const;

/**
 * Loads the three CSVs from /data into the raw source tables, byte for byte (everything stays text).
 * Only loads a source if its table is empty, so running it twice does nothing the second time.
 */
export async function loadSources(sql: Sql) {
  const result: Record<string, { loaded: number; skipped_already_loaded: boolean }> = {};
  for (const [name, { table, file }] of Object.entries(SOURCES)) {
    const [{ n }] = await sql`select count(*)::int as n from ${sql(table)}`;
    if (n > 0) { result[name] = { loaded: 0, skipped_already_loaded: true }; continue; }
    const rows = parseCsv(readFileSync(join(process.cwd(), "data", file), "utf8"));
    // keep the CSV order: raw_id 1..n is the line number in the file
    for (let i = 0; i < rows.length; i += 1000) await sql`insert into ${sql(table)} ${sql(rows.slice(i, i + 1000))}`;
    result[name] = { loaded: rows.length, skipped_already_loaded: false };
  }
  return result;
}
