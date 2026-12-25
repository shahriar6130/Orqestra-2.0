import Link from "next/link";
import { connection } from "next/server";
import { NoAccess } from "@/components/ui/NoAccess";
import { allowed } from "@/server/page-access";
import { Holidays } from "@/components/settings/Holidays";
import { LeaveTypes } from "@/components/settings/LeaveTypes";
import { PolicyForm } from "@/components/settings/PolicyForm";
import { DatabaseForm } from "@/components/settings/DatabaseForm";
import { databaseUrl, describeDatabaseUrl } from "@/server/database-config";
import { isLocalSetup } from "@/server/office-bootstrap";
import { CompanyForm } from "@/components/settings/CompanyForm";
import { EmailForm } from "@/components/settings/EmailForm";
import { listOutbox, publicMailSettings } from "@/server/mail-settings";
import { suggestDomainFromName } from "@/lib/company-email";
import { getCompanyProfile } from "@/server/org/profile";
import { db } from "@/server/db";
import { getWorkspace } from "@/server/workspace";
import { LogoForm } from "@/components/settings/LogoForm";
import { FtpServerForm } from "@/components/settings/FtpServerForm";
import { publicFtpSettings } from "@/server/ftp-settings";
import { demoSite } from "@/lib/demo-site";
import { WebsiteForm } from "@/components/settings/WebsiteForm";
import { DEFAULT_INTRO } from "@/lib/website";
import { getWebsite } from "@/server/org/website";
import { publicPortalBase } from "@/server/public-portal-url";
import { AiForm } from "@/components/settings/AiForm";
import { InterviewSettingsForm } from "@/components/settings/InterviewSettingsForm";
import { getInterviewSettings } from "@/server/interview-settings";
import { publicAiSettings } from "@/server/ai-settings";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/PageHeader";
import { listLeaveTypes } from "@/server/hr/leave";
import { getPolicyForEdit, listHolidays } from "@/server/hr/policy";

export const instant = false;

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await connection();
  if (!(await allowed("settings.edit"))) return <NoAccess />;
  const platform = await allowed("data.manage");
  const tabs = [["general", "General"], ...(platform ? [["company", "Company"], ["website", "Website"], ["ai", "AI"], ["database", "Database"], ["mail", "Email"], ["ftp", "FTP"], ["access", "Access"]] : [])] as const;
  const asked = (await searchParams).tab;
  const tab = tabs.some(([k]) => k === asked) ? asked! : "general";

  const company = platform && tab === "company" ? await getCompanyProfile() : null;
  const website = platform && tab === "website" ? await getWebsite() : null;
  const general = tab === "general" ? await Promise.all([getPolicyForEdit(), listHolidays(), listLeaveTypes()]) : null;
  let dbAvailable = false;
  if (platform && tab === "database") { try { await db.$queryRaw`SELECT 1`; dbAvailable = true; } catch { /* shown as unavailable */ } }
  const dbTarget = platform && tab === "database" ? describeDatabaseUrl(databaseUrl()) : null;
  const canChangeDb = platform && tab === "database" && (await isLocalSetup()) && getWorkspace() === "real";
  const serverAi = process.env.AI_PROVIDER || "mock";
  const aiLabel = serverAi === "mock" ? "the built-in sample AI" : `${serverAi}${process.env.AI_SERVICE_URL ? ` at ${new URL(process.env.AI_SERVICE_URL).host}` : ""}`;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Settings" />
      {demoSite() ? <p role="note" className="-mt-2 border border-line bg-tint px-4 py-3 text-[14px] text-ink">Demo: change anything that stays inside the app. The AI, mail, FTP and database settings are switched off here.</p> : null}
      <nav aria-label="Settings sections" className="-mt-2 flex gap-1 overflow-x-auto border-b border-line">
        {tabs.map(([key, name]) => (
          <Link key={key} href={`/settings?tab=${key}`} aria-current={tab === key ? "page" : undefined}
            className={`shrink-0 border-b-2 px-4 py-3 text-[15px] transition-colors duration-base ${tab === key ? "border-brand-strong text-ink" : "border-transparent text-muted hover:text-ink"}`}>{name}</Link>
        ))}
      </nav>

      {tab === "general" && general ? <>
        <Card>
          <h2 className="mb-4 text-[17px] font-semibold text-ink">Work policy</h2>
          <PolicyForm policy={{ ...general[0], aiDailyCallCap: platform ? general[0].aiDailyCallCap : 0 }} showAiCap={platform} />
        </Card>
        <Card><h2 className="mb-4 text-[17px] font-semibold text-ink">Holidays</h2><Holidays holidays={general[1]} /></Card>
        <Card><h2 className="mb-4 text-[17px] font-semibold text-ink">Leave types</h2><LeaveTypes types={general[2].map((t) => ({ id: t.id, name: t.name, annualDays: t.annualDays }))} /></Card>
      </> : null}

      {tab === "company" && company ? <>
        <Card><h2 className="mb-4 text-[17px] font-semibold text-ink">Company logo</h2><LogoForm hasLogo={Boolean(company.logoPath)} name={company.name} /></Card>
        <Card><h2 className="mb-3 text-[17px] font-semibold text-ink">Company details</h2><CompanyForm company={company} suggestedDomain={suggestDomainFromName(company.name)} /></Card>
      </> : null}

      {platform && tab === "website" && website ? <Card>
        <h2 className="mb-1 text-[17px] font-semibold text-ink">Public website</h2>
        <p className="mb-5 max-w-[60ch] text-[14px] text-muted">The page people see before they sign in: open roles, accounts, applications and AI interviews. Turn it off to show a short “closed for now” page.</p>
        <WebsiteForm active={website.active} headline={website.custom.headline ? website.headline : ""} intro={website.custom.intro ? website.intro : ""} about={website.about ?? ""} contact={website.contact ?? ""}
          defaults={{ headline: `Find your next role at ${website.company}`, intro: DEFAULT_INTRO }} portalOrigin={await publicPortalBase()} />
      </Card> : null}

      {platform && tab === "ai" ? <Card>
        <h2 className="mb-3 text-[17px] font-semibold text-ink">AI connection</h2>
        <AiForm saved={publicAiSettings()} serverDefault={aiLabel} />
      </Card> : null}

      {platform && tab === "ai" ? <Card>
        <h2 className="mb-3 text-[17px] font-semibold text-ink">AI interview</h2>
        <InterviewSettingsForm saved={await getInterviewSettings()} />
      </Card> : null}

      {platform && tab === "database" ? <Card>
        <h2 className="mb-2 text-[17px] font-semibold text-ink">Database</h2>
        <p className="text-ink">{dbAvailable ? "Connected" : "Unavailable"}{dbTarget ? <> to <code className="font-mono">{dbTarget}</code> (password hidden)</> : null}</p>
        {canChangeDb ? <details className="mt-4">
          <summary className="cursor-pointer text-[15px] font-medium text-brand-strong">Change database</summary>
          <p className="mb-3 mt-3 max-w-[60ch] text-[14px] text-muted">Point Orqestra at another PostgreSQL database that already holds an Orqestra company. You will be asked to check the connection, type the database name and enter your password. Everyone signs in again afterwards.</p>
          <DatabaseForm />
        </details> : <p className="mt-3 text-[14px] text-muted">This server&rsquo;s database is set by its administrator (DATABASE_URL), so it can&rsquo;t be changed here.</p>}
        <p className="mt-4 text-[14px]"><Link href="/settings/database" className="text-brand-strong underline underline-offset-4">Export, import and data retention</Link></p>
      </Card> : null}

      {platform && tab === "mail" ? <Card>
        <h2 className="mb-3 text-[17px] font-semibold text-ink">Email</h2>
        <EmailForm settings={publicMailSettings()} envOverride={Boolean(process.env.BREVO_API_KEY)} demo={demoSite()} outbox={await listOutbox(demoSite() ? 40 : 20)} />
      </Card> : null}

      {platform && tab === "ftp" ? <Card>
        <h2 className="mb-3 text-[17px] font-semibold text-ink">FTP server</h2>
        <FtpServerForm settings={publicFtpSettings()} />
      </Card> : null}

      {platform && tab === "access" ? <Card>
        <h2 className="mb-2 text-[17px] font-semibold text-ink">People and access</h2>
        <p className="text-ink">
          Invite, change roles and deactivate people on the <Link href="/employees" className="text-brand-strong underline underline-offset-4">Employees</Link> page. See what changed in the <Link href="/audit" className="text-brand-strong underline underline-offset-4">audit log</Link>, or handle candidate requests under <Link href="/settings/data" className="text-brand-strong underline underline-offset-4">data rights</Link>.
        </p>
      </Card> : null}
    </div>
  );
}
