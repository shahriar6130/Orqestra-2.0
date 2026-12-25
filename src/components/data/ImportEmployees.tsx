"use client";
// Issue #21: upload a CSV of new people. Shows one result per line, with the activation link
// when no email service is set up.
import { Upload } from "lucide-react";
import { useActionState } from "react";
import { importEmployeesAction, type ImportState } from "@/app/(app)/settings/database/actions";
import { Button } from "@/components/ui/Button";

const TEMPLATE = "name,email,title,department,role,start_date,onboarding_email\r\nNadia Rahman,nadia.rahman@yourcompany.com,Designer,Design,EMPLOYEE,2027-01-05,nadia@example.com\r\n";
const field = "h-11 w-full max-w-[360px] rounded-control border border-line bg-surface px-3 text-[15px] text-ink";

export function ImportEmployees() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importEmployeesAction, {});
  const results = state.results ?? [];
  const count = (s: string) => results.filter((r) => r.status === s).length;
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[14px] text-muted">
        One person per line. Columns: name, email (company sign-in), title, department, role (EMPLOYEE or ADMIN), start_date (YYYY-MM-DD), onboarding_email (where the activation link goes; defaults to the company email).
        People whose email already has an account are skipped.{" "}
        <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`} download="orqestra-import-template.csv" className="text-brand-strong underline underline-offset-4">Download the template</a>
      </p>
      <form action={action} className="flex flex-col gap-3">
        <label htmlFor="import-file" className="text-[13px] font-medium text-ink">CSV file</label>
        <input id="import-file" name="file" type="file" accept=".csv,text/csv" required className="text-[14px]" />
        <label className="flex items-start gap-2 text-[14px] text-ink"><input type="checkbox" name="createDepartments" className="mt-1" />Create departments that don&rsquo;t exist yet</label>
        <label className="flex items-start gap-2 text-[14px] text-ink"><input type="checkbox" name="confirmed" required className="mt-1" />I confirm the company mailboxes exist and the onboarding contacts are correct.</label>
        <label htmlFor="import-password" className="text-[13px] font-medium text-ink">Your password</label>
        <div className="flex flex-wrap items-center gap-3">
          <input id="import-password" name="password" type="password" autoComplete="current-password" className={field} />
          <Button type="submit" variant="secondary" disabled={pending} leading={<Upload size={16} aria-hidden />}>{pending ? "Importing…" : "Import employees"}</Button>
        </div>
      </form>
      {state.error ? <p role="alert" className="text-[13px] text-danger">{state.error}</p> : null}
      {results.length ? (
        <div role="status" className="flex flex-col gap-2">
          <p className="text-[14px] text-ink">{count("created")} created · {count("skipped")} skipped · {count("failed")} failed</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[14px]">
              <thead className="text-[13px] text-muted"><tr><th className="pb-2 pr-3 font-medium">Line</th><th className="pb-2 pr-3 font-medium">Email</th><th className="pb-2 pr-3 font-medium">Result</th><th className="pb-2 font-medium">Activation link or note</th></tr></thead>
              <tbody className="divide-y divide-line">
                {results.map((r) => (
                  <tr key={r.line}>
                    <td className="py-2 pr-3 tabular-nums text-muted">{r.line}</td>
                    <td className="py-2 pr-3 text-ink">{r.email || "–"}</td>
                    <td className={`py-2 pr-3 ${r.status === "failed" ? "text-danger" : r.status === "created" ? "text-success" : "text-muted"}`}>{r.status === "created" ? "Created" : r.status === "skipped" ? "Skipped" : "Failed"}</td>
                    <td className="py-2 text-ink">{r.link ? <input readOnly value={r.link} aria-label={`Activation link for ${r.email}`} onFocus={(e) => e.currentTarget.select()} className="h-9 w-full min-w-[280px] rounded-control border border-line bg-surface px-2 font-mono text-[12px]" /> : r.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
