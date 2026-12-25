import { UserMinus } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { ExitStateChip, WarningChip } from "@/components/exit/Chips";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { fmtDate } from "@/lib/format";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { listExitCases } from "@/server/hr/exit";
import { allowed } from "@/server/page-access";
import { getLocale, getT } from "@/server/i18n";

export const instant = false;

const FILTERS = [{ key: "", label: "exit.filter_all" }, { key: "OPEN", label: "exit.filter_open" }, { key: "DONE", label: "exit.filter_closed" }] as const;

export default async function ExitPage({ searchParams }: { searchParams: Promise<{ state?: string }> }) {
  await connection();
  const t = await getT();
  const locale = await getLocale();
  if (!(await allowed("exit.view"))) return <NoAccess />;
  const { state = "" } = await searchParams;
  const user = await getSignedInUser();
  const canManage = can("exit.manage", user?.role);
  const isStaff = canManage;
  const cases = await listExitCases(state === "OPEN" || state === "DONE" ? { state } : undefined);
  const reason = (c: string) => t(`exit.reason_${c}`);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title={isStaff ? t("exit.cases") : t("exit.my_tasks")} />
        {canManage ? (
          <Link href="/exit/new" className="inline-flex h-10 items-center gap-2 rounded-control bg-action px-4 text-[15px] font-medium text-on-action hover:bg-action-hover">
            <UserMinus size={16} aria-hidden /> {t("exit.open_case")}
          </Link>
        ) : null}
      </div>
      <Card>
        {isStaff ? (
          <nav className="mb-4 flex gap-2" aria-label={t("exit.filter_aria")}>
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={f.key ? `/exit?state=${f.key}` : "/exit"}
                aria-current={state === f.key ? "page" : undefined} data-nav-swap
                className={`inline-flex h-9 items-center rounded-control border px-3.5 text-[14px] ${state === f.key ? "border-brand-strong bg-brand-strong text-white" : "border-line text-ink"}`}
              >
                {t(f.label)}
              </Link>
            ))}
          </nav>
        ) : null}
        {cases.length === 0 ? (
          <p className="text-muted">{isStaff ? t("exit.none_staff") : t("exit.none_mine")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[15px]">
              <thead className="text-[13px] text-muted">
                <tr>
                  <th className="pb-2 font-medium">{t("exit.col_person")}</th>
                  <th className="pb-2 font-medium">{t("exit.col_lwd")}</th>
                  <th className="hidden pb-2 font-medium md:table-cell">{t("exit.col_reason")}</th>
                  <th className="pb-2 font-medium">{isStaff ? t("exit.col_tasks_done") : t("exit.col_my_tasks_done")}</th>
                  <th className="pb-2 font-medium">{t("exit.col_state")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {cases.map((c) => (
                  <tr key={c.id} className="hover:bg-tint/60">
                    <td className="py-2.5 pr-3"><Link href={`/exit/${c.id}`} className="text-ink hover:text-brand-strong">{c.name}</Link><p className="text-[13px] text-muted">{c.title}</p></td>
                    <td className="py-2.5 pr-3 text-ink">{fmtDate(c.lastWorkingDay, undefined, locale)}</td>
                    <td className="hidden py-2.5 pr-3 text-muted md:table-cell">{reason(c.reasonCode)}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-ink">{t("exit.count_of", { done: c.done, total: c.total })}</td>
                    <td className="py-2.5"><span className="flex flex-wrap gap-2"><ExitStateChip state={c.state} />{c.warning.warn ? <WarningChip /> : null}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
