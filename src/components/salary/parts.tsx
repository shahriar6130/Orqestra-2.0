// Shared pieces of the Salary pages: the tabs, a figure tile, and the package table. Server components, no client code.
import Link from "next/link";
import type { ReactNode } from "react";
import { StatusPill } from "@/components/ui/Status";
import { fmtMoney, REVISION_LABEL, type Line, type RevisionKind } from "@/lib/salary";

export function SalaryTabs({ current, admin, waiting = 0 }: { current: "mine" | "people" | "payroll" | "advances"; admin: boolean; waiting?: number }) {
  const item = (id: string, href: string, text: string, badge = 0) => (
    <Link key={id} href={href} aria-current={current === id ? "page" : undefined} className={`inline-flex h-10 items-center gap-2 border-b-2 px-4 text-[15px] ${current === id ? "border-brand font-medium text-ink" : "border-transparent text-muted hover:text-ink"}`}>
      {text}{badge ? <span className="rounded-full bg-brand px-2 text-[12px] font-medium text-white tabular-nums">{badge}</span> : null}
    </Link>
  );
  return (
    <nav aria-label="Salary sections" className="-mt-2 flex flex-wrap gap-1 border-b border-line">
      {item("mine", "/salary", "My salary")}
      {admin ? <>{item("people", "/salary/people", "People", 0)}{item("payroll", "/salary/payroll", "Payroll")}{item("advances", "/salary/advances", "Advances", waiting)}</> : null}
    </nav>
  );
}

export function Tile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "danger" | "success" }) {
  return (
    <div>
      <p className="text-[13px] text-muted">{label}</p>
      <p className={`text-[22px] font-semibold tabular-nums ${tone === "danger" ? "text-danger" : tone === "success" ? "text-success" : "text-ink"}`}>{value}</p>
      {sub ? <p className="text-[13px] text-muted">{sub}</p> : null}
    </div>
  );
}

const sumOf = (l: Line[]) => l.reduce((s, x) => s + x.amount, 0);

/** Basic, allowances, gross, deductions, take-home: the pay package as a short statement. */
export function PackageTable({ basic, earnings, deductions }: { basic: number; earnings: Line[]; deductions: Line[] }) {
  const gross = basic + sumOf(earnings), ded = sumOf(deductions);
  const row = (name: string, amount: number, key: string, strong = false, minus = false) => (
    <tr key={key} className={strong ? "font-semibold text-ink" : "text-ink"}><td className="py-1.5 pr-4">{name}</td><td className="py-1.5 text-right tabular-nums">{minus ? "−" : ""}{fmtMoney(amount)}</td></tr>
  );
  return (
    <table className="w-full max-w-[460px] text-left text-[15px]">
      <caption className="sr-only">Monthly pay package</caption>
      <tbody className="divide-y divide-line">
        {row("Basic salary", basic, "basic")}
        {earnings.map((l, i) => row(l.name, l.amount, `e${i}`))}
        {row("Gross pay", gross, "gross", true)}
        {deductions.map((l, i) => row(l.name, l.amount, `d${i}`, false, true))}
        {row("Take-home before leave and bonuses", gross - ded, "net", true)}
      </tbody>
    </table>
  );
}

export const kindLabel = (k: RevisionKind) => REVISION_LABEL[k] ?? k;

export function RevisionState({ state }: { state: "PROPOSED" | "APPROVED" | "REJECTED" }) {
  return state === "PROPOSED" ? <StatusPill tone="warning">Waiting for approval</StatusPill> : state === "REJECTED" ? <StatusPill tone="danger">Rejected</StatusPill> : <StatusPill tone="success">Approved</StatusPill>;
}

export function RunState({ state }: { state: "DRAFT" | "APPROVED" | "PAID" }) {
  return state === "DRAFT" ? <StatusPill tone="warning">Draft</StatusPill> : state === "APPROVED" ? <StatusPill tone="neutral">Approved, not paid</StatusPill> : <StatusPill tone="success">Paid</StatusPill>;
}

export const pct = (n: number | null) => (n === null ? "" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`);
