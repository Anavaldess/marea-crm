import type { ReactNode } from "react";

export const fmtInt = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("en-GB").format(n));
export const fmtEur = (n: number | string | null | undefined) =>
  n == null ? "—" : new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(Number(n));
export const fmtPct = (n: number) => `${n.toFixed(1)}%`;
export const fmtDate = (d: Date | string | null | undefined) =>
  d == null ? "—" : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Europe/Madrid" }).format(new Date(d));
export const fmtDateTime = (d: Date | string | null | undefined) =>
  d == null ? "—" : new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(d));

export function H1({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-5">
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
      {sub && <p className="text-stone-600 mt-1 max-w-3xl">{sub}</p>}
    </div>
  );
}

export function Card({ title, children, className = "" }: { title?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-stone-200 bg-white p-4 ${className}`}>
      {title && <h2 className="font-semibold mb-3">{title}</h2>}
      {children}
    </section>
  );
}

export function Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <div className="text-xs uppercase tracking-wide text-stone-500">{label}</div>
      <div className="text-2xl font-semibold tabular-nums mt-1">{value}</div>
      {sub && <div className="text-sm text-stone-600 mt-1">{sub}</div>}
    </div>
  );
}

const STAGE: Record<string, string> = {
  prospect: "bg-sky-50 text-sky-800 ring-sky-200",
  new: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  regular: "bg-stone-100 text-stone-800 ring-stone-300",
  lapsed: "bg-amber-50 text-amber-800 ring-amber-200",
};
export function Stage({ stage }: { stage: string }) {
  return <span className={`inline-block rounded px-1.5 py-0.5 text-xs ring-1 ${STAGE[stage] ?? "bg-stone-100 ring-stone-200"}`}>{stage}</span>;
}

/** Consent shown as a state, not a checkbox: granted + reachable, granted but no address, or none. */
export function Consent({ channel, granted, reachable }: { channel: string; granted: boolean; reachable: boolean }) {
  const cls = reachable ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
    : granted ? "bg-amber-50 text-amber-800 ring-amber-200" : "bg-stone-50 text-stone-400 ring-stone-200 line-through";
  const title = reachable ? `${channel}: consented and reachable` : granted ? `${channel}: consented but no usable address` : `${channel}: no consent`;
  return <span title={title} className={`inline-block rounded px-1.5 py-0.5 text-xs ring-1 ${cls}`}>{channel}</span>;
}

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-stone-500 border-b border-stone-200">
            {head.map((h, i) => <th key={i} className="py-2 pr-3 font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-stone-100">{children}</tbody>
      </table>
    </div>
  );
}

export function Sql({ children }: { children: string }) {
  return <pre className="mt-2 overflow-x-auto rounded bg-stone-900 text-stone-100 text-xs p-3 font-mono">{children}</pre>;
}
