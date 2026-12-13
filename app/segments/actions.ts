"use server";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { cleanDef, countSegment, describe, type SegmentDef } from "@/lib/segments";

/** Live count while the criteria change. Consent is applied inside countSegment, not here. */
export async function previewCount(raw: Record<string, unknown>) {
  const def = cleanDef(raw);
  return { def, rule: describe(def), ...(await countSegment(db(), def)) };
}

/** Saves the DEFINITION (criteria as JSON), never the rows. */
export async function saveSegment(raw: Record<string, unknown>, name: string, purpose: string, id?: number) {
  const def: SegmentDef = cleanDef(raw);
  const sql = db();
  const n = name.trim().slice(0, 120) || "Untitled segment";
  const pu = purpose.trim().slice(0, 500) || null;
  let segId = id;
  if (segId) await sql`update segment set name = ${n}, purpose = ${pu}, definition = ${sql.json(def as never)}, updated_at = now() where segment_id = ${segId}`;
  else [{ segment_id: segId }] = await sql`insert into segment (name, purpose, definition) values (${n}, ${pu}, ${sql.json(def as never)}) returning segment_id`;
  redirect(`/segments/${segId}`);
}
