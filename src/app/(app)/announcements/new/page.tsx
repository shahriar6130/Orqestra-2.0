import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { AnnouncementForm } from "@/components/announcements/AnnouncementForm";
import { NoAccess } from "@/components/ui/NoAccess";
import { PageHeader } from "@/components/ui/PageHeader";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { allowed } from "@/server/page-access";

export const instant = false;

export default async function NewAnnouncementPage() {
  await connection();
  if (!(await allowed("announcements.submit"))) return <NoAccess />;
  const user = await getSignedInUser();
  return <div className="space-y-6">
    <Link href="/announcements" className="inline-flex min-h-9 items-center gap-2 text-sm text-brand-strong hover:underline"><ArrowLeft size={14} aria-hidden />Announcements</Link>
    <PageHeader title="New announcement" />
    <AnnouncementForm needsApproval={!can("announcements.publish", user?.role)} />
  </div>;
}
