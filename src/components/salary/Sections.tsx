// Sections used by both "My salary" and the HR view of one person, so the two always show the same facts.
import Link from "next/link";
import { DoButton } from "@/components/salary/Do";
import { kindLabel, pct, RevisionState, RunState } from "@/components/salary/parts";
import { Card } from "@/components/ui/Card";
import { StatusPill } from "@/components/ui/Status";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { fmtMoney, METHOD_LABEL } from "@/lib/salary";
import { cancelAdvanceAction } from "@/app/(app)/salary/actions";
import type { AccountView, AdvanceView, PayslipRow, RevisionView } from "@/server/salary";

export function History({ items, children }: { items: RevisionView[]; children?: (r: RevisionView) => React.ReactNode }) {
  if (!items.length) return <p className="text-[15px] text-muted">No salary has been recorded yet.</p>;
  return (
    <ol className="flex flex-col divide-y divide-line">
      {items.map((r) => (
        <li key={r.id} className="flex flex-col gap-1.5 py-3" data-testid="salary-revision">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[15px] font-medium text-ink">{fmtDate(r.effectiveFrom)}, {r.effectiveFrom.slice(0, 4)}</span>
            <span className="text-[14px] text-muted">{kindLabel(r.kind)}</span>
            <span className="text-[15px] tabular-nums text-ink">{fmtMoney(r.gross)} <span className="text-[13px] text-muted">gross</span></span>
            {r.changePercent !== null && r.state === "APPROVED" ? <span className={`text-[13px] tabular-nums ${r.changePercent >= 0 ? "text-success" : "text-danger"}`}>{pct(r.changePercent)}</span> : null}
            {r.state !== "APPROVED" ? <RevisionState state={r.state} /> : null}
          </div>
          {r.reason ? <p className="max-w-[70ch] text-[14px] text-muted">{r.reason}</p> : null}
          <p className="text-[13px] text-muted">Proposed by {r.proposedBy}{r.decidedBy ? `, ${r.state === "REJECTED" ? "rejected" : "approved"} by ${r.decidedBy}` : ""}{r.decisionNote ? `: “${r.decisionNote}”` : ""}</p>
          {children?.(r)}
        </li>
      ))}
    </ol>
  );
}

export function Payslips({ rows, showState = false }: { rows: PayslipRow[]; showState?: boolean }) {
  if (!rows.length) return <p className="text-[15px] text-muted">No payslips yet. They appear here once the month&apos;s pay has been paid.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-[15px]">
        <thead className="text-[13px] text-muted"><tr><th className="pb-2 font-medium">Month</th><th className="pb-2 text-right font-medium">Gross</th><th className="pb-2 text-right font-medium">Deductions</th><th className="pb-2 text-right font-medium">Net pay</th>{showState ? <th className="pb-2 pl-4 font-medium">Run</th> : <th className="pb-2 pl-4 font-medium">Paid</th>}<th className="pb-2" /></tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((p) => (
            <tr key={p.id} data-testid="payslip-row">
              <td className="py-2.5 text-ink">{p.monthLabel}</td>
              <td className="py-2.5 text-right tabular-nums">{fmtMoney(p.gross)}</td>
              <td className="py-2.5 text-right tabular-nums">{fmtMoney(p.totalDeductions)}</td>
              <td className="py-2.5 text-right font-medium tabular-nums text-ink">{fmtMoney(p.net)}</td>
              <td className="py-2.5 pl-4 text-[14px] text-muted">{showState ? <RunState state={p.runState} /> : p.paidAt ? fmtDateTime(p.paidAt) : ""}</td>
              <td className="py-2.5 pl-4 text-right"><Link href={`/salary/payslips/${p.id}`} className="text-[14px] text-brand-strong hover:underline">Open</Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AccountSummary({ account }: { account: AccountView | null }) {
  if (!account) return <p className="text-[15px] text-muted">No payment account has been saved yet.</p>;
  return (
    <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px] text-ink">
      <span className="font-medium">{METHOD_LABEL[account.method]}{account.method === "BANK" && account.bankName ? `, ${account.bankName}` : ""}</span>
      {account.masked ? <span className="tabular-nums">{account.masked}</span> : null}
      <span className="text-muted">{account.accountName}</span>
      {account.verified ? <StatusPill tone="success">Confirmed by {account.verifiedBy}</StatusPill> : <StatusPill tone="warning">Not confirmed yet</StatusPill>}
    </p>
  );
}

const ADVANCE_TONE: Record<string, "success" | "warning" | "danger" | "neutral"> = { REQUESTED: "warning", APPROVED: "success", REJECTED: "danger", REPAID: "neutral", CANCELLED: "neutral" };
const ADVANCE_LABEL: Record<string, string> = { REQUESTED: "Waiting for HR", APPROVED: "Being repaid", REJECTED: "Not approved", REPAID: "Repaid", CANCELLED: "Cancelled" };

export function Advances({ items, canCancel = false }: { items: AdvanceView[]; canCancel?: boolean }) {
  if (!items.length) return <p className="text-[15px] text-muted">No advances.</p>;
  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map((a) => (
        <li key={a.id} className="flex flex-col gap-1 py-3" data-testid="advance">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-[16px] font-medium tabular-nums text-ink">{fmtMoney(a.amount)}</span>
            <StatusPill tone={ADVANCE_TONE[a.state] ?? "neutral"}>{ADVANCE_LABEL[a.state] ?? a.state}</StatusPill>
            <span className="text-[13px] text-muted">{a.installments} × {fmtMoney(a.perMonth)}{a.state === "APPROVED" || a.state === "REPAID" ? ` · repaid ${fmtMoney(a.repaid)}` : ""} · asked {fmtDate(a.createdAt)}</span>
          </div>
          <p className="max-w-[70ch] text-[14px] text-muted">{a.reason}</p>
          {a.decidedBy ? <p className="text-[13px] text-muted">{a.state === "REJECTED" ? "Turned down" : "Approved"} by {a.decidedBy}{a.decisionNote ? `: “${a.decisionNote}”` : ""}</p> : null}
          {canCancel && a.state === "REQUESTED" ? <div className="pt-1"><DoButton small action={cancelAdvanceAction.bind(null, a.id)} label="Cancel this request" /></div> : null}
        </li>
      ))}
    </ul>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <Card>
      <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
      {hint ? <p className="mb-3 mt-1 max-w-[70ch] text-[14px] text-muted">{hint}</p> : <div className="mb-3" />}
      {children}
    </Card>
  );
}
