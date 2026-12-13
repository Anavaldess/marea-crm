/**
 * Synthetic data generator for the Marea Surf School CRM (Somo, Cantabria).
 *
 * EVERYTHING HERE IS INVENTED. Names are random combinations of common Spanish
 * first names and surnames, emails and phones are generated, no row comes from
 * a real company.
 *
 * Writes three CSVs (one per source) with defects injected on purpose, plus the
 * ground truth: which invented person each source row really belongs to, and a
 * list of every defect and how many of each. The ground truth is what lets us
 * check the identity resolution against reality (npm run check:truth).
 *
 * Deterministic: same seed, same files.   Run: npm run generate
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

// ---------- seeded random ----------
let seed = 20261215;
function rnd(): number {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];
const chance = (p: number) => rnd() < p;
function shuffle<T>(xs: T[]): T[] { for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; } return xs; }

// ---------- vocab ----------
const FIRST_F = ["María","Lucía","Paula","Laura","Marta","Sara","Carmen","Ana","Irene","Elena","Claudia","Nerea","Alba","Andrea","Noelia","Inés","Julia","Sofía","Rocío","Beatriz","Ainhoa","Lorena","Cristina","Natalia","Raquel","Patricia","Silvia","Mónica","Leire","Aitana"];
const FIRST_M = ["Pablo","Javier","Daniel","Alejandro","David","Sergio","Adrián","Álvaro","Diego","Hugo","Mario","Iván","Rubén","Jorge","Marcos","Óscar","Raúl","Víctor","Andrés","Gonzalo","Íñigo","Nicolás","Martín","Héctor","Tomás","Joaquín","Ignacio","Samuel","Rodrigo","Lucas"];
const SURN = ["García","Fernández","González","Rodríguez","López","Martínez","Sánchez","Pérez","Gómez","Martín","Jiménez","Ruiz","Hernández","Díaz","Moreno","Muñoz","Álvarez","Romero","Alonso","Gutiérrez","Navarro","Torres","Domínguez","Vázquez","Ramos","Gil","Ramírez","Serrano","Blanco","Molina","Morales","Suárez","Ortega","Delgado","Castro","Ortiz","Rubio","Marín","Sanz","Núñez","Iglesias","Medina","Garrido","Cortés","Castillo","Santos","Lozano","Guerrero","Cano","Prieto","Méndez","Cruz","Calvo","Gallego","Vidal","León","Márquez","Herrera","Peña","Flores"];
const CITIES = ["Santander","Santander","Santander","Somo","Ribamontán al Mar","Torrelavega","Laredo","Bilbao","Madrid","Madrid","Valladolid","Burgos"];
const DOMAINS = ["gmail.com","gmail.com","gmail.com","hotmail.com","yahoo.es","outlook.com","icloud.com"];

const START = new Date("2025-01-02T00:00:00");
const END = new Date("2026-12-14T21:00:00");
const DAY = 86400000;

// ---------- people ----------
type Archetype = "member" | "bono" | "occasional" | "course_only" | "prospect_app" | "prospect_web" | "shop_only" | "parent";
interface Person {
  pid: string; first: string; last1: string; last2: string; email: string; email2?: string;
  phone: string; birth: Date; city: string; archetype: Archetype; level: string;
  prefDow: number; prefHour: number; start: Date; end: Date; optIn: boolean;
  hasCard: boolean; cardRegistered: boolean; card?: string;
  defects: string[];
}
const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const usedEmails = new Set<string>();
const usedPhones = new Set<string>();
function makeEmail(first: string, last: string): string {
  const f = strip(first).toLowerCase(), l = strip(last).toLowerCase();
  for (;;) {
    const local = pick([`${f}.${l}`, `${f}${l}`, `${f[0]}${l}`, `${f}_${l}`, `${f}${l}${int(1, 99)}`, `${f}.${l}${int(70, 99)}`]);
    const e = `${local}@${pick(DOMAINS)}`;
    if (!usedEmails.has(e)) { usedEmails.add(e); return e; }
  }
}
function makePhone(): string {
  for (;;) { const p = `${pick(["6","6","6","7"])}${int(10000000, 99999999)}`; if (!usedPhones.has(p)) { usedPhones.add(p); return p; } }
}
const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const randDate = (a: Date, b: Date) => new Date(a.getTime() + rnd() * (b.getTime() - a.getTime()));

const counts: Record<Archetype, number> = { member: 55, bono: 105, occasional: 140, course_only: 45, prospect_app: 40, prospect_web: 25, shop_only: 30, parent: 15 };
const people: Person[] = [];
let n = 0;
for (const [arch, k] of Object.entries(counts) as [Archetype, number][]) {
  for (let i = 0; i < k; i++) {
    const fem = chance(0.48);
    const first = pick(fem ? FIRST_F : FIRST_M), last1 = pick(SURN), last2 = pick(SURN);
    const age = arch === "parent" ? int(34, 50) : int(17, 52);
    // activity window
    let start = randDate(START, new Date(END.getTime() - 20 * DAY));
    let end = new Date(Math.min(END.getTime(), start.getTime() + int(30, 600) * DAY));
    if (arch === "member" || arch === "bono") { if (chance(0.55)) end = randDate(new Date(END.getTime() - 25 * DAY), END); }
    if (arch === "occasional" && chance(0.15)) { start = randDate(new Date(END.getTime() - 50 * DAY), new Date(END.getTime() - 10 * DAY)); end = start; }
    people.push({
      pid: `P${String(++n).padStart(4, "0")}`, first, last1, last2,
      email: makeEmail(first, last1), phone: makePhone(),
      birth: new Date(2026 - age, int(0, 11), int(1, 28)), city: pick(CITIES), archetype: arch,
      level: pick(["beginner", "beginner", "intermediate", "intermediate", "advanced"]),
      prefDow: int(1, 7), prefHour: pick([9, 10, 10, 11, 12, 16, 17, 18, 18, 19]),
      start, end, optIn: chance(0.62),
      hasCard: arch === "shop_only" || ((arch === "member" || arch === "bono") && chance(0.6)) || (arch === "occasional" && chance(0.15)),
      cardRegistered: true, defects: [],
    });
  }
}

// ---------- defect plans (who gets what) ----------
const surfers = people.filter(p => ["member", "bono", "occasional"].includes(p.archetype));
const pool = shuffle([...surfers]);
const take = (k: number) => pool.splice(0, k);

const twoAccounts = take(12);            // two app accounts, two emails, same phone  -> pass 3 should merge
twoAccounts.forEach(p => { p.email2 = makeEmail(p.first, p.last2); p.defects.push("two_app_accounts_same_phone"); });

const householdPairs: [Person, Person][] = [];  // two different people sharing one phone -> pass 3 will WRONGLY merge
for (const p of take(3)) {
  const fem = chance(0.5);
  const sib: Person = { ...p, pid: `P${String(++n).padStart(4, "0")}`, first: pick(fem ? FIRST_F : FIRST_M),
    email: "", birth: new Date(p.birth.getFullYear() + int(1, 4), int(0, 11), int(1, 28)), defects: [], email2: undefined,
    prefDow: int(1, 7), start: randDate(START, new Date(END.getTime() - 60 * DAY)), hasCard: false, archetype: "occasional" };
  sib.end = new Date(Math.min(END.getTime(), sib.start.getTime() + int(30, 300) * DAY));
  sib.email = makeEmail(sib.first, sib.last1);
  people.push(sib);
  p.defects.push("shares_phone_with_family_member"); sib.defects.push("shares_phone_with_family_member");
  householdPairs.push([p, sib]);
}

const reviewCases = take(8);             // took a course with a work email and a new phone: same name + birth date only -> pass 4 queue
const reviewAlt = new Map<string, { email: string; phone: string }>();
reviewCases.forEach(p => { reviewAlt.set(p.pid, { email: `${strip(p.first).toLowerCase()}.${strip(p.last1).toLowerCase()}@empresa-${int(1, 30)}.es`, phone: makePhone() }); p.defects.push("course_with_work_email_and_new_phone"); });

const gmailVariants = pool.filter(p => p.email.endsWith("@gmail.com")).slice(0, 8);
gmailVariants.forEach(p => pool.splice(pool.indexOf(p), 1));   // dots / +tags on gmail in the course form
gmailVariants.forEach(p => p.defects.push("gmail_dot_or_plus_variant"));

const anonCard = take(10);               // surfers whose beach-hut loyalty card was never registered (no phone): cannot be linked
anonCard.forEach(p => { p.hasCard = true; p.cardRegistered = false; p.defects.push("unregistered_shop_card"); });
people.filter(p => p.archetype === "shop_only").slice(0, 12).forEach(p => { p.cardRegistered = false; p.defects.push("unregistered_shop_card"); });

const caseSpace = new Set(take(25).map(p => p.pid)); // email typed with caps / spaces in the app
const revokers = new Set(shuffle(people.filter(p => p.optIn && ["member", "bono", "occasional"].includes(p.archetype))).slice(0, 15).map(p => p.pid));

// courses: surfers that also took a course or camp (cross-source overlap)
const courseSurfers = shuffle(surfers.filter(p => !reviewCases.includes(p))).slice(0, 70);

let cardSeq = 100000;
for (const p of people) if (p.hasCard) p.card = String(cardSeq += int(3, 40));

// ---------- formatting helpers (with noise) ----------
const pad = (x: number) => String(x).padStart(2, "0");
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isoTime = (d: Date) => `${iso(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dmy = (d: Date) => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const dmyTime = (d: Date) => `${dmy(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fullName = (p: Person) => `${p.first} ${p.last1} ${p.last2}`;
function phoneFmt(ph: string, style = int(0, 5)): string {
  const s = ph;
  return [`+34 ${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}`, s, `0034${s}`, `${s.slice(0, 3)}-${s.slice(3, 5)}-${s.slice(5, 7)}-${s.slice(7)}`, `(+34) ${s.slice(0, 3)} ${s.slice(3, 5)} ${s.slice(5, 7)} ${s.slice(7)}`, `${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}`][style];
}
function messyName(p: Person): string {
  const r = rnd();
  if (r < 0.15) return fullName(p).toUpperCase();
  if (r < 0.30) return strip(fullName(p));
  if (r < 0.38) return `  ${p.first}  ${p.last1} `;
  if (r < 0.45) return `${p.first} ${p.last1}`.toLowerCase();
  return `${p.first} ${p.last1}`;
}
function atHour(d: Date, h: number) { const x = day(d); x.setHours(Math.max(7, Math.min(22, h + int(-1, 1))), pick([0, 5, 10, 15, 20, 30, 40, 45, 50])); return x; }
function nextVisit(from: Date, p: Person, gapDays: number): Date {
  // jump ~gapDays forward, then snap to preferred weekday 70% of the time
  let d = new Date(from.getTime() + Math.max(1, gapDays + int(-2, 2)) * DAY);
  if (chance(0.7)) { const dow = ((d.getDay() + 6) % 7) + 1; d = new Date(d.getTime() + ((p.prefDow - dow + 7) % 7) * DAY); }
  return atHour(d, chance(0.75) ? p.prefHour : pick([10, 12, 17, 18]));
}

// ---------- rows + ground truth ----------
type Row = Record<string, string>;
const app: Row[] = [], shop: Row[] = [], courses: Row[] = [];
const truth: { source: string; row: number; person: string }[] = [];
const push = (src: "app" | "shop" | "courses", r: Row, pid: string) => {
  const arr = src === "app" ? app : src === "shop" ? shop : courses;
  arr.push(r); truth.push({ source: src, row: arr.length, person: pid });   // row = 1-based position in the CSV = raw_id after loading
};
let appEv = 500000, ticket = 70000, signup = 3000, appUser = 10000;
const injected: Record<string, number> = {};
const inj = (k: string, by = 1) => (injected[k] = (injected[k] ?? 0) + by);

function appAccount(p: Person, email: string, created: Date) {
  const uid = `U${appUser += int(1, 9)}`;
  let shown = email;
  if (caseSpace.has(p.pid)) { shown = pick([email.toUpperCase(), ` ${email}`, `${email} `, email.replace(/^./, c => c.toUpperCase())]); inj("app_email_case_or_spaces_rows"); }
  return { uid, shown, phone: phoneFmt(p.phone, 0), created };
}
function appRow(p: Person, acc: ReturnType<typeof appAccount>, type: string, product: string, at: Date, price: number, optIn: boolean) {
  push("app", { app_event_id: `E${appEv += int(1, 7)}`, app_user_id: acc.uid, full_name: `${p.first} ${p.last1} ${p.last2}`, email: acc.shown,
    phone: acc.phone, birth_date: iso(p.birth), event_type: type, product, event_at: isoTime(at), price_eur: price.toFixed(2), marketing_opt_in: String(optIn) }, p.pid);
}

for (const p of people) {
  const surfs = ["member", "bono", "occasional"].includes(p.archetype);
  if (surfs || p.archetype === "prospect_app") {
    const accs = [appAccount(p, p.email, atHour(p.start, p.prefHour))];
    // second account opened part-way through the person's activity (never after it, never after the export date)
    if (p.email2) accs.push(appAccount(p, p.email2, atHour(randDate(p.start, new Date(Math.min(p.end.getTime(), END.getTime() - DAY))), p.prefHour)));
    let optIn = p.optIn;
    for (const acc of accs) appRow(p, acc, "account_created", "", acc.created, 0, optIn);
    const accAt = (d: Date) => (accs.length > 1 && d >= accs[1].created ? accs[1] : accs[0]);
    const revokeAt = revokers.has(p.pid) ? randDate(p.start, p.end) : null;
    if (p.archetype === "prospect_app") continue;

    let d = atHour(p.start, p.prefHour);
    if (p.archetype === "occasional") {
      const visits = p.start.getTime() === p.end.getTime() ? 1 : int(1, 6);
      for (let v = 0; v < visits && d <= END; v++) {
        if (revokeAt && d > revokeAt && optIn) { optIn = false; inj("consent_revoked_later"); }
        appRow(p, accAt(d), "single_lesson", "Clase suelta (2h, tabla y neopreno incluidos)", d, 35, optIn);
        if (p.hasCard && chance(0.6)) push("shop", shopRow(p, d, pick(["Alquiler tabla 2h", "Alquiler tabla + neopreno 2h"]), "rental", pick([15, 20])), p.pid);
        d = nextVisit(d, p, int(10, 70));
      }
    } else if (p.archetype === "bono") {
      let left = 0;
      while (d <= p.end && d <= END) {
        if (revokeAt && d > revokeAt && optIn) { optIn = false; inj("consent_revoked_later"); }
        if (left === 0) { appRow(p, accAt(d), "bono10_purchase", "Bono 10 clases", new Date(d.getTime() - 60000 * 5), 250, optIn); left = 10; }
        appRow(p, accAt(d), "lesson", "bono10", d, 0, optIn); left--;
        d = nextVisit(d, p, int(6, 16));
      }
    } else { // member
      let month = -1;
      while (d <= p.end && d <= END) {
        if (revokeAt && d > revokeAt && optIn) { optIn = false; inj("consent_revoked_later"); }
        const m = d.getFullYear() * 12 + d.getMonth();
        if (m !== month) { appRow(p, accAt(d), "surf_club_month", "Surf Club (cuota mensual)", new Date(d.getTime() - 60000 * 3), 79, optIn); month = m; }
        appRow(p, accAt(d), "lesson", "surf_club", d, 0, optIn);
        d = nextVisit(d, p, int(4, 10));
      }
      if (chance(0.3)) appRow(p, accs[0], "shop_order", pick(["Tabla softboard 7'", "Neopreno 4/3", "Leash 7'", "Sudadera Marea"]), randDate(p.start, p.end), pick([189, 159, 25, 45]), optIn);
    }
    // beach hut (rental, shop and bar) around their sessions
    if (p.hasCard) {
      const tickets = int(2, p.archetype === "member" ? 25 : 10);
      for (let t = 0; t < tickets; t++) {
        const at = atHour(randDate(p.start, p.end), p.prefHour + 1);
        const [item, cat, amt] = pick([["Café con leche", "drinks", 1.8], ["Caña", "drinks", 2.5], ["Bocadillo", "food", 4.5], ["Açaí bowl", "food", 6.5], ["Cera", "gear", 4], ["Leash", "gear", 25], ["Alquiler tabla 2h", "rental", 15]] as const);
        push("shop", shopRow(p, at, item, cat, amt), p.pid);
      }
    }
  }
  if (p.archetype === "shop_only") {
    for (let t = 0, k = int(3, 30); t < k; t++) {
      const at = atHour(randDate(p.start, END), pick([8, 9, 11, 17]));
      const [item, cat, amt] = pick([["Café con leche", "drinks", 1.8], ["Caña", "drinks", 2.5], ["Bocadillo", "food", 4.5], ["Açaí bowl", "food", 6.5]] as const);
      push("shop", shopRow(p, at, item, cat, amt), p.pid);
    }
  }
}

function shopRow(p: Person, at: Date, item: string, category: string, amount: number): Row {
  return { ticket_id: `T${ticket += int(1, 13)}`, card_number: p.card ?? "", holder_name: chance(0.5) ? `${strip(p.first).toUpperCase()} ${p.last1[0]}.` : "",
    card_phone: p.cardRegistered ? phoneFmt(p.phone) : "", sold_at: dmyTime(at), item, category, amount_eur: amount.toFixed(2).replace(".", ",") };
}

// courses source
function courseRow(p: Person, form: string, course: string, price: number, at: Date, opts: Partial<Row> = {}) {
  let email = p.email;
  const mobile = phoneFmt(p.phone);
  if (caseSpace.has(p.pid) && chance(0.5)) email = email.toUpperCase();
  const r: Row = { signup_id: `S${signup += int(1, 5)}`, full_name: messyName(p), email, mobile, birth_date: dmy(p.birth), city: chance(0.9) ? p.city : "",
    form, course, level: form === "course" ? p.level : "", signed_up_on: dmy(at), price_eur: price.toFixed(2),
    consent_newsletter: p.optIn ? "si" : "no", consent_whatsapp: chance(0.35) ? "si" : "no", ...opts };
  push("courses", r, p.pid);
  return r;
}
const COURSES = [["Curso de iniciación (5 días)", 140], ["Perfeccionamiento: lectura de olas", 90], ["Surf camp fin de semana", 220], ["Surfskate para surfistas", 40]] as const;
for (const p of courseSurfers) {
  const [c, price] = pick(COURSES);
  const r = courseRow(p, "course", c, price, randDate(p.start, p.end));
  if (gmailVariants.includes(p)) {
    const [local] = p.email.split("@");
    r.email = chance(0.5) && local.length > 3 ? `${local.slice(0, 2)}.${local.slice(2).replace(/\./g, "")}@gmail.com` : `${local}+marea@gmail.com`;
    if (r.email === p.email) r.email = `${local}+cursos@gmail.com`;
    r.mobile = ""; inj("gmail_dot_or_plus_variant_rows");
  }
}
for (const p of gmailVariants) if (!courseSurfers.includes(p)) {
  const [local] = p.email.split("@");
  courseRow(p, "course", COURSES[0][0], COURSES[0][1], randDate(p.start, p.end), { email: `${local}+marea@gmail.com`, mobile: "" }); inj("gmail_dot_or_plus_variant_rows");
}
for (const p of reviewCases) {
  const alt = reviewAlt.get(p.pid)!;
  const [rc, rp] = pick(COURSES);
  courseRow(p, "course", rc, rp, randDate(p.start, p.end), { email: alt.email, mobile: phoneFmt(alt.phone) });
  inj("course_with_work_email_and_new_phone_rows");
}
for (const p of people.filter(x => x.archetype === "course_only")) {
  const at = randDate(START, new Date(END.getTime() - 15 * DAY));
  courseRow(p, "course", COURSES[0][0], COURSES[0][1], at);
  if (chance(0.3)) { const [c2, p2] = pick(COURSES); courseRow(p, "course", c2, p2, new Date(at.getTime() + int(30, 120) * DAY)); }
}
for (const p of people.filter(x => x.archetype === "prospect_web")) courseRow(p, "trial_request", "Clase de prueba gratuita", 0, randDate(START, END), { level: "" });
for (const p of people.filter(x => x.archetype === "parent")) courseRow(p, "birthday_party", "Cumpleaños surfero en la playa (10 niños)", 220, randDate(START, END), { level: "" });

// course rows with empty email (phone still there) -> pass 2
shuffle(courses.map((r, i) => i).filter(i => courses[i].email && courses[i].mobile && !reviewCases.some(p => truth.find(t => t.source === "courses" && t.row === i + 1)?.person === p.pid)))
  .slice(0, 20).forEach(i => { courses[i].email = ""; inj("course_rows_empty_email"); });
// phone typed into the name field
shuffle(courses.map((r, i) => i).filter(i => courses[i].mobile)).slice(0, 6).forEach(i => { courses[i].full_name = courses[i].mobile; inj("course_rows_phone_in_name_field"); });
// unusable emails
shuffle(courses.map((r, i) => i).filter(i => courses[i].email && courses[i].mobile)).slice(0, 8).forEach(i => {
  courses[i].email = pick(["no tengo", "-", courses[i].email.split("@")[0] + "@gmail", "n/a", courses[i].email.replace("@", " @ ")]); inj("course_rows_unusable_email");
});
// consent collected long ago and never confirmed: early-2025 course signups with consent (natural, counted later in the app)

// exact duplicate rows (same export line twice)
function dup(src: "shop" | "courses", k: number) {
  const arr = src === "shop" ? shop : courses;
  for (const i of shuffle(arr.map((_, j) => j)).slice(0, k)) {
    const pid = truth.find(t => t.source === src && t.row === i + 1)!.person;
    push(src, { ...arr[i] }, pid); inj(`${src}_exact_duplicate_rows`);
  }
}
dup("shop", 12); dup("courses", 6);

// ---------- sort rows chronologically like a real export, keep truth aligned ----------
function sortSource(src: "app" | "shop" | "courses", arr: Row[], key: (r: Row) => string) {
  const idx = arr.map((r, i) => ({ r, pid: truth.find(t => t.source === src && t.row === i + 1)!.person })).sort((a, b) => key(a.r).localeCompare(key(b.r)));
  arr.length = 0; idx.forEach(x => arr.push(x.r));
  const rest = truth.filter(t => t.source !== src); truth.length = 0; truth.push(...rest);
  idx.forEach((x, i) => truth.push({ source: src, row: i + 1, person: x.pid }));
}
const dmyKey = (s: string) => { const [d, m, y] = s.slice(0, 10).split("/"); return `${y}-${m}-${d}${s.slice(10)}`; };
sortSource("app", app, r => r.event_at);
sortSource("shop", shop, r => dmyKey(r.sold_at) + r.ticket_id);
sortSource("courses", courses, r => dmyKey(r.signed_up_on) + r.signup_id);

// ---------- write ----------
function csv(rows: Row[]): string {
  const cols = Object.keys(rows[0]);
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  return [cols.join(","), ...rows.map(r => cols.map(c => esc(r[c] ?? "")).join(","))].join("\n") + "\n";
}
const out = join(process.cwd(), "data");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "app_events.csv"), csv(app));
writeFileSync(join(out, "shop_tickets.csv"), csv(shop));
writeFileSync(join(out, "course_signups.csv"), csv(courses));

const inSources = new Set(truth.map(t => t.person));
const summary = {
  generated_with_seed: 20261215,
  rows: { app: app.length, shop: shop.length, courses: courses.length, total: app.length + shop.length + courses.length },
  true_people_in_sources: inSources.size,
  people_in_more_than_one_source: [...inSources].filter(pid => new Set(truth.filter(t => t.person === pid).map(t => t.source)).size > 1).length,
  defects_people: {
    two_app_accounts_same_phone: twoAccounts.length,
    family_members_sharing_a_phone_pairs: householdPairs.length,
    course_with_work_email_and_new_phone: reviewCases.length,
    gmail_dot_or_plus_variant: gmailVariants.length,
    unregistered_shop_card: people.filter(p => p.defects.includes("unregistered_shop_card")).length,
    unregistered_shop_card_who_also_surf: anonCard.length,
    email_case_or_spaces_in_app: caseSpace.size,
    consent_revoked_later: injected["consent_revoked_later"] ?? 0,
  },
  defects_rows: injected,
  date_formats: { app: "yyyy-mm-dd hh:mm", shop: "dd/mm/yyyy hh:mm", courses: "dd/mm/yyyy" },
  phone_formats: ["+34 612 345 678", "612345678", "0034612345678", "612-34-56-78", "(+34) 612 34 56 78", "612 345 678"],
};
writeFileSync(join(out, "ground_truth.json"), JSON.stringify({ summary, people: people.filter(p => inSources.has(p.pid)).map(p => ({ pid: p.pid, name: fullName(p), archetype: p.archetype, defects: p.defects })), rows: truth }, null, 1));
console.log(JSON.stringify(summary, null, 2));
