"use client";
import { useEffect, useState, useTransition } from "react";
import { previewCount, saveSegment } from "./actions";
import type { SegmentDef } from "@/lib/segments";

type Raw = Record<string, unknown>;
const LIFECYCLE = ["prospect", "new", "regular", "lapsed"];
const CATS = ["climbing", "coffee", "food", "gear", "rental", "course", "party"];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const PRESETS: { label: string; def: Raw }[] = [
  { label: "Bono almost used up", def: { channel: "email", bonoSessionsLeftMax: 2, lastPurchaseWithinDays: 30 } },
  { label: "First visit, no second", def: { channel: "email", climbingVisitsMax: 1, firstVisitOlderThanDays: 14, firstVisitWithinDays: 60, controlGroupPct: 10 } },
  { label: "Top 10% by value", def: { channel: "email", topDecileOnly: true } },
  { label: "Lapsed 3–9 months", def: { channel: "email", lastPurchaseOlderThanDays: 90, lastPurchaseWithinDays: 270 } },
  { label: "Prospects who never paid", def: { channel: "email", lifecycle: ["prospect"] } },
  { label: "Regulars who never bought gear", def: { channel: "email", lifecycle: ["regular"], climbingVisitsMin: 5, neverBoughtCategory: "gear" } },
  { label: "Re-permission (consent > 18 months)", def: { channel: "email", consentOlderThanDays: 540 } },
];

export default function Builder({ initial, id, initialName = "", initialPurpose = "" }: { initial?: SegmentDef; id?: number; initialName?: string; initialPurpose?: string }) {
  const [def, setDef] = useState<Raw>((initial as unknown as Raw) ?? { channel: "email" });
  const [name, setName] = useState(initialName);
  const [purpose, setPurpose] = useState(initialPurpose);
  const [res, setRes] = useState<{ total: number; control: number; audience: number; rule: string[] } | null>(null);
  const [pending, start] = useTransition();
  const [saving, startSave] = useTransition();

  useEffect(() => {
    const t = setTimeout(() => start(async () => setRes(await previewCount(def))), 150);
    return () => clearTimeout(t);
  }, [def]);

  const set = (k: string, v: unknown) => setDef((d) => { const n = { ...d }; if (v === "" || v === false || v == null) delete n[k]; else n[k] = v; return n; });
  const numField = (k: string, label: string, suffix = "") => (
    <label className="flex items-center gap-2 text-sm">
      <span className="w-56 text-stone-600">{label}</span>
      <input type="number" min={0} value={(def[k] as number | undefined) ?? ""} onChange={(e) => set(k, e.target.value === "" ? "" : Number(e.target.value))}
        className="border border-stone-300 rounded px-2 py-1 w-24 bg-white" />
      <span className="text-stone-500 text-xs">{suffix}</span>
    </label>
  );
  const lc = (def.lifecycle as string[] | undefined) ?? [];

  return (
    <div className="grid md:grid-cols-[1fr_20rem] gap-6">
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <span className="text-xs text-stone-500 self-center">Start from the activation menu:</span>
          {PRESETS.map((p) => (
            <button key={p.label} onClick={() => { setDef(p.def); if (!id) setName(p.label); }} className="text-xs rounded-full border border-stone-300 px-2.5 py-1 hover:bg-stone-100">{p.label}</button>
          ))}
        </div>
        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-wide text-stone-500 mb-1">Channel</legend>
          <div className="flex gap-4 text-sm">
            {["email", "whatsapp"].map((c) => (
              <label key={c} className="flex items-center gap-1.5"><input type="radio" checked={def.channel === c} onChange={() => set("channel", c)} /> {c}</label>
            ))}
          </div>
          <p className="text-xs text-stone-500">Only contacts who consented to this channel and have a usable address on it can ever enter. This is not a filter you can remove.</p>
        </fieldset>
        <fieldset className="space-y-2">
          <legend className="text-xs uppercase tracking-wide text-stone-500 mb-1">Who</legend>
          <div className="flex flex-wrap gap-3 text-sm">
            <span className="w-56 text-stone-600">Lifecycle stage (any of)</span>
            {LIFECYCLE.map((s) => (
              <label key={s} className="flex items-center gap-1"><input type="checkbox" checked={lc.includes(s)} onChange={(e) => set("lifecycle", e.target.checked ? [...lc, s] : lc.filter((x) => x !== s))} /> {s}</label>
            ))}
          </div>
          {numField("lastPurchaseWithinDays", "Last purchase within", "days")}
          {numField("lastPurchaseOlderThanDays", "Last purchase more than", "days ago")}
          {numField("climbingVisitsMin", "Climbing visits at least")}
          {numField("climbingVisitsMax", "Climbing visits at most")}
          {numField("firstVisitOlderThanDays", "First visit more than", "days ago")}
          {numField("firstVisitWithinDays", "First visit within the last", "days")}
          {numField("minSpend12m", "12-month spend at least", "€")}
          {numField("bonoSessionsLeftMax", "Bono sessions left at most", "bono buyers only")}
          {numField("consentOlderThanDays", "Consent given more than", "days ago")}
          <label className="flex items-center gap-2 text-sm"><span className="w-56 text-stone-600">Has bought</span>
            <select value={(def.boughtCategory as string) ?? ""} onChange={(e) => set("boughtCategory", e.target.value)} className="border border-stone-300 rounded px-2 py-1 bg-white"><option value="">—</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><span className="w-56 text-stone-600">Has never bought</span>
            <select value={(def.neverBoughtCategory as string) ?? ""} onChange={(e) => set("neverBoughtCategory", e.target.value)} className="border border-stone-300 rounded px-2 py-1 bg-white"><option value="">—</option>{CATS.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><span className="w-56 text-stone-600">First known through</span>
            <select value={(def.acquiredVia as string) ?? ""} onChange={(e) => set("acquiredVia", e.target.value)} className="border border-stone-300 rounded px-2 py-1 bg-white"><option value="">—</option><option value="app">app</option><option value="cafe">café</option><option value="courses">web forms</option></select></label>
          <label className="flex items-center gap-2 text-sm"><span className="w-56 text-stone-600">Usually climbs on</span>
            <select value={(def.preferredDay as number) ?? ""} onChange={(e) => set("preferredDay", e.target.value ? Number(e.target.value) : "")} className="border border-stone-300 rounded px-2 py-1 bg-white"><option value="">—</option>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></label>
          <label className="flex items-center gap-2 text-sm"><span className="w-56 text-stone-600">Top 10% by 12-month spend</span><input type="checkbox" checked={!!def.topDecileOnly} onChange={(e) => set("topDecileOnly", e.target.checked)} /></label>
          <label className="flex items-center gap-2 text-sm"><span className="w-56 text-stone-600">Exclude active members</span><input type="checkbox" checked={!!def.excludeMembers} onChange={(e) => set("excludeMembers", e.target.checked)} /></label>
          {numField("controlGroupPct", "Hold out as control group", "% (0–50)")}
        </fieldset>
      </div>

      <aside className="md:sticky md:top-4 self-start rounded-lg border border-stone-200 bg-stone-50 p-4 space-y-3">
        <div className="text-xs uppercase tracking-wide text-stone-500">Live count</div>
        <div className={`text-4xl font-semibold tabular-nums ${pending ? "opacity-40" : ""}`}>{res ? res.audience : "…"}</div>
        {res && res.control > 0 && <div className="text-sm text-stone-600">+ {res.control} in the control group (not exported)</div>}
        {res && <ul className="text-xs text-stone-600 list-disc pl-4 space-y-0.5">{res.rule.map((r) => <li key={r} className={r.startsWith("ALWAYS") ? "font-semibold text-stone-800" : ""}>{r}</li>)}</ul>}
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Segment name" className="w-full border border-stone-300 rounded px-2 py-1 bg-white text-sm" />
        <textarea value={purpose} onChange={(e) => setPurpose(e.target.value)} placeholder="What it is for" rows={3} className="w-full border border-stone-300 rounded px-2 py-1 bg-white text-sm" />
        <button disabled={saving} onClick={() => startSave(() => saveSegment(def, name, purpose, id))} className="w-full rounded bg-orange-600 text-white py-1.5 text-sm disabled:opacity-50">
          {saving ? "Saving…" : id ? "Save changes (definition only)" : "Save segment (definition only)"}
        </button>
      </aside>
    </div>
  );
}
