"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Forbidden } from "@/server/guard";
import {
  addAdjustment, cancelAdvance, decideAdvance, decidePayroll, decideRevision, preparePayroll, proposeRevision, recalculatePayroll, removeAdjustment, requestAdvance, SalaryError, savePaymentAccount, verifyPaymentAccount,
} from "@/server/salary";
import type { PayrollAction } from "@/lib/salary";

export type SalaryState = { error?: string; ok?: string };

function describe(error: unknown): SalaryState {
  if (error instanceof SalaryError) return { error: error.message };
  if (error instanceof Forbidden) return { error: "You cannot do that. Sign in again if this looks wrong." };
  throw error;
}
const refresh = () => revalidatePath("/salary", "layout");
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === "string" ? v : ""; };
const number = (f: FormData, k: string) => { const v = text(f, k).replace(/[,\s৳]/g, ""); return v === "" ? NaN : Number(v); };
const json = (f: FormData, k: string): unknown => { try { const v = text(f, k); return v ? JSON.parse(v) : []; } catch { return null; } };

export async function proposeRevisionAction(employeeId: string, _prev: SalaryState, form: FormData): Promise<SalaryState> {
  try {
    const r = await proposeRevision(employeeId, { basic: number(form, "basic"), earnings: json(form, "earnings"), deductions: json(form, "deductions"), effectiveFrom: text(form, "effectiveFrom"), kind: text(form, "kind"), reason: text(form, "reason") });
    refresh();
    return { ok: r.approved ? "Saved. It takes effect on the date you chose." : "Sent to the Super Admin for approval." };
  } catch (e) { return describe(e); }
}

export async function decideRevisionAction(id: string, decision: "approve" | "reject", note: string): Promise<SalaryState> {
  try { await decideRevision(id, decision, note); refresh(); return { ok: decision === "approve" ? "Approved." : "Rejected." }; } catch (e) { return describe(e); }
}

export async function savePaymentAccountAction(_prev: SalaryState, form: FormData): Promise<SalaryState> {
  try {
    await savePaymentAccount({ method: text(form, "method"), bankName: text(form, "bankName"), branch: text(form, "branch"), accountName: text(form, "accountName"), accountNumber: text(form, "accountNumber") });
    refresh();
    return { ok: "Saved. HR will confirm it before the next payday." };
  } catch (e) { return describe(e); }
}

export async function verifyAccountAction(employeeId: string): Promise<SalaryState> {
  try { await verifyPaymentAccount(employeeId); refresh(); return { ok: "Confirmed." }; } catch (e) { return describe(e); }
}

export async function requestAdvanceAction(_prev: SalaryState, form: FormData): Promise<SalaryState> {
  try { await requestAdvance({ amount: number(form, "amount"), installments: number(form, "installments"), reason: text(form, "reason") }); refresh(); return { ok: "Sent to HR." }; } catch (e) { return describe(e); }
}

export async function cancelAdvanceAction(id: string): Promise<SalaryState> {
  try { await cancelAdvance(id); refresh(); return {}; } catch (e) { return describe(e); }
}

export async function decideAdvanceAction(id: string, decision: "approve" | "reject", note: string): Promise<SalaryState> {
  try { await decideAdvance(id, decision, note); refresh(); return {}; } catch (e) { return describe(e); }
}

export async function preparePayrollAction(_prev: SalaryState, form: FormData): Promise<SalaryState> {
  const month = text(form, "month");
  try { await preparePayroll(month); } catch (e) { return describe(e); }
  refresh();
  redirect(`/salary/payroll/${month}`);
}

export async function recalculateAction(month: string): Promise<SalaryState> {
  try { await recalculatePayroll(month); refresh(); return { ok: "Recalculated." }; } catch (e) { return describe(e); }
}

export async function decidePayrollAction(month: string, action: PayrollAction, reference: string): Promise<SalaryState> {
  try { await decidePayroll(month, action, { reference }); } catch (e) { return describe(e); }
  refresh();
  if (action === "delete") redirect("/salary/payroll");
  return {};
}

export async function addAdjustmentAction(slipId: string, _prev: SalaryState, form: FormData): Promise<SalaryState> {
  try { await addAdjustment(slipId, { label: text(form, "label"), kind: text(form, "kind"), amount: number(form, "amount") }); refresh(); return { ok: "Added." }; } catch (e) { return describe(e); }
}

export async function removeAdjustmentAction(slipId: string, index: number): Promise<SalaryState> {
  try { await removeAdjustment(slipId, index); refresh(); return {}; } catch (e) { return describe(e); }
}
