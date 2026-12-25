// The payslip as a PDF, built from the same data as the payslip page (so access rules stay in getPayslip).
import { ADJUSTMENT_LABEL, fmtMoney } from "@/lib/salary";
import { Doc } from "@/server/pdf";
import type { PayslipDetail } from "@/server/salary";

export async function payslipPdf(s: PayslipDetail, company: string): Promise<Uint8Array> {
  const d = await Doc.create({ title: `Payslip ${s.monthLabel} ${s.person.name}`, footer: `${company}  |  Confidential: payslip for ${s.person.name}, ${s.monthLabel}` });
  d.letterhead(company, "Payslip");
  d.title(`Payslip, ${s.monthLabel}`, s.state === "PAID" ? undefined : `This is a ${s.state === "DRAFT" ? "draft" : "approved run that is not paid yet"}. Amounts may still change.`);
  d.pairs([["Name", s.person.name], ["Position", `${s.person.title}${s.person.department ? `, ${s.person.department}` : ""}`], ["Paid to", s.payTo?.label ?? "-"], ...(s.paidAt ? [["Paid on", s.paidAt.slice(0, 10) + (s.paymentRef ? `  (reference ${s.paymentRef})` : "")] as [string, string]] : [])]);

  const earn: string[][] = [["Basic salary", fmtMoney(s.basic)], ...s.earnings.map((l) => [l.name, fmtMoney(l.amount)])];
  if (s.notEmployedCut) earn.push(["Days before joining or after leaving", fmtMoney(-s.notEmployedCut)]);
  for (const a of s.adjustments.filter((x) => x.amount > 0)) earn.push([`${ADJUSTMENT_LABEL[a.kind]}: ${a.label}`, fmtMoney(a.amount)]);
  earn.push(["Gross pay", fmtMoney(s.gross)]);
  d.heading("Earnings");
  d.table([{ header: "Item", width: 4 }, { header: "Amount", width: 1.6, align: "right" }], earn, { totals: true });

  const a = s.attendance; const unpaid = a.absentDays + a.unpaidLeaveDays;
  const ded: string[][] = s.deductions.map((l) => [l.name, fmtMoney(l.amount)]);
  if (s.unpaidCut) ded.push([`Absent or unpaid leave, ${unpaid} day${unpaid === 1 ? "" : "s"}`, fmtMoney(s.unpaidCut)]);
  if (s.advanceRepayment) ded.push(["Salary advance instalment", fmtMoney(s.advanceRepayment)]);
  for (const x of s.adjustments.filter((y) => y.amount < 0)) ded.push([x.label, fmtMoney(-x.amount)]);
  d.heading("Deductions");
  if (ded.length) { ded.push(["Total deductions", fmtMoney(s.totalDeductions)]); d.table([{ header: "Item", width: 4 }, { header: "Amount", width: 1.6, align: "right" }], ded, { totals: true }); } else d.paragraph("None.", { muted: true });

  d.heading("Net pay");
  d.paragraph(fmtMoney(s.net), { size: 22, bold: true });
  d.heading("Attendance this month");
  d.pairs([["Working days in the month", String(a.workingDays)], ["Days employed", String(a.employedDays)], ["Present", String(a.presentDays)], ["Paid leave", String(a.paidLeaveDays)], ["Unpaid leave", String(a.unpaidLeaveDays)], ["Absent", String(a.absentDays)]], { labelWidth: 220 });
  return d.bytes();
}
