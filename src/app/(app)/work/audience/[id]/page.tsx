import { publicPortalBase } from "@/server/public-portal-url";
import { audienceSetupUrl } from "@/server/hiring/audience-policy";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { StageChip } from "@/components/hiring/StageChip";
import { Card } from "@/components/ui/Card";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { getAudienceMember } from "@/server/hiring/audience";
import { allowed } from "@/server/page-access";
import { saveContact } from "../actions";

export const instant = false;
export default async function Member({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ edit?: string; error?: string }>;
}) {
  await connection();
  if (!(await allowed("hiring.manage"))) return <NoAccess />;
  const person = await getAudienceMember((await params).id);
  if (!person) notFound();
  const { edit, error } = await searchParams;
  const setupUrl = person.needsPassword && edit !== "1" ? audienceSetupUrl(await publicPortalBase()) : null;
  const path = `/work/audience/${person.id}`;
  return <div className="space-y-5">
    <Link href="/work/audience" className="text-brand-strong">← Website Audience</Link>
    <PageHeader title={person.name} />
    <Card>
      <p className="mb-3 text-muted">{person.email}</p>
      {setupUrl && <p className="mb-3 break-all text-sm text-ink">Password setup: <a className="text-brand-strong underline" href={setupUrl} target="_blank" rel="noopener noreferrer">{setupUrl}</a></p>}
      {edit === "1" ? <form action={saveContact.bind(null, person.id)} className="grid max-w-md gap-4">
        <label>Name<input className="mt-1 block h-11 w-full border border-line bg-surface px-3" name="name" required minLength={2} maxLength={120} defaultValue={person.name} /></label>
        <label>Phone<input className="mt-1 block h-11 w-full border border-line bg-surface px-3" type="tel" name="phone" maxLength={32} defaultValue={person.phone ?? ""} /></label>
        {error && <p role="alert">Could not save. Check the name and phone number.</p>}
        <div><button className="h-10 bg-action px-4 text-on-action">Save changes</button><Link href={path} className="ml-3 inline-flex h-10 items-center bg-danger px-4 text-white">Cancel</Link></div>
      </form> : <div className="flex justify-between"><span>{person.phone || "No phone number"}</span><Link className="text-brand-strong underline" href={`${path}?edit=1`}>Edit</Link></div>}
    </Card>
    <Card>
      <h2 className="mb-3 font-medium">Applications</h2>
      {person.applications.length ? person.applications.map(app => <div key={app.id} className="flex items-center justify-between gap-3 border-t border-line py-3">
        <Link className="text-brand-strong underline" href={`/hiring/applications/${app.id}`}>{app.job.title}</Link>
        <StageChip stage={app.stage} />
      </div>) : "No applications"}
    </Card>
  </div>;
}
