/**
 * Normalisation: raw value in, comparable value out.
 * Pure functions. They NEVER guess: if a value cannot be parsed, they return null.
 * The raw value stays untouched in the source table; these only feed the golden record.
 */

/** Trim + lowercase. For gmail.com / googlemail.com only, remove dots and +tags in the
 *  local part, because Google delivers all those variants to the same inbox (documented
 *  behaviour). Other providers do not guarantee it, so we leave their addresses alone. */
export function normEmail(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const e = raw.trim().toLowerCase();
  // one @, something before it, a domain with a dot after it, no spaces
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(e)) return null;
  let [local, domain] = e.split("@");
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") {
    local = local.split("+")[0].replace(/\./g, "");
    if (!local) return null;
  }
  return `${local}@${domain}`;
}

/** Spanish phone numbers to +34XXXXXXXXX. Accepts spaces, dashes, brackets, +34 / 0034 prefix.
 *  Only 9-digit numbers starting 6, 7, 8 or 9 are valid; anything else is null. */
export function normPhone(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  let d = raw.replace(/[\s\-().]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  if (!/^\d+$/.test(d)) return null;
  if (d.length === 13 && d.startsWith("0034")) d = d.slice(4);
  else if (d.length === 11 && d.startsWith("34")) d = d.slice(2);
  if (!/^[6789]\d{8}$/.test(d)) return null;
  return `+34${d}`;
}

/** Name for COMPARISON only: trim, collapse spaces, lowercase, strip accents.
 *  If the "name" is mostly digits (a phone typed in the name field) it is not a name: null. */
export function normName(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const n = raw.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  if (!n) return null;
  const digits = n.replace(/\D/g, "").length;
  if (digits >= 3) return null;
  if (!/[a-z]/.test(n)) return null;
  return n;
}

/** Display name: keep the person's own spelling, just tidy spaces; title-case only if it was SHOUTED or all lowercase. */
export function displayName(raw: string | null | undefined): string | null {
  if (normName(raw) == null) return null;
  const t = raw!.replace(/\s+/g, " ").trim();
  if (t === t.toUpperCase() || t === t.toLowerCase())
    return t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, s, c) => s + c.toUpperCase());
  return t;
}

/** Comparison key for name matching: first name + first surname only, so
 *  "María López García" and "MARIA LOPEZ" compare equal. */
export function nameKey(raw: string | null | undefined): string | null {
  const n = normName(raw);
  if (!n) return null;
  const parts = n.split(" ");
  if (parts.length < 2) return null;
  return `${parts[0]} ${parts[1]}`;
}

/** Dates: "yyyy-mm-dd[ hh:mm]" or "dd/mm/yyyy[ hh:mm]". Returns an ISO string (local time, no zone) or null.
 *  Rejects impossible dates (31/02/2025) instead of rolling them over. */
export function normDate(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim();
  let y: number, m: number, d: number, hh = 0, mm = 0;
  let r = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (r) { y = +r[1]; m = +r[2]; d = +r[3]; if (r[4]) { hh = +r[4]; mm = +r[5]; } }
  else {
    r = s.match(/^(\d{2})\/(\d{2})\/(\d{4})(?: (\d{2}):(\d{2}))?$/);
    if (!r) return null;
    d = +r[1]; m = +r[2]; y = +r[3]; if (r[4]) { hh = +r[4]; mm = +r[5]; }
  }
  const dt = new Date(Date.UTC(y, m - 1, d, hh, mm));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || hh > 23 || mm > 59) return null;
  const p = (x: number) => String(x).padStart(2, "0");
  return `${y}-${p(m)}-${p(d)}T${p(hh)}:${p(mm)}:00`;
}

/** Money: "110.00" or "4,50" -> number. Null if not a number. */
export function normAmount(raw: string | null | undefined): number | null {
  if (raw == null || raw.trim() === "") return null;
  const s = raw.trim().replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100) / 100;
}

/** "si"/"sí"/"yes"/"true" -> true, "no"/"false" -> false, anything else -> null (unknown is NOT consent). */
export function normBool(raw: string | null | undefined): boolean | null {
  if (raw == null) return null;
  const s = raw.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (["si", "yes", "true", "1", "y"].includes(s)) return true;
  if (["no", "false", "0", "n"].includes(s)) return false;
  return null;
}

/** Beach-hut loyalty card: digits only. */
export function normCard(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const s = raw.trim();
  return /^\d{4,}$/.test(s) ? s : null;
}
