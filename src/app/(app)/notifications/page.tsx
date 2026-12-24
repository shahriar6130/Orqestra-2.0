import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { PageHeader } from "@/components/ui/PageHeader";
import { Card } from "@/components/ui/Card";
import { db } from "@/server/db";
import { getSignedInUser } from "@/server/current-user";
import { listNotifications } from "@/server/notifications";
import { markAllReadAction, setEmailAction } from "./actions";

export const metadata = { title: "Notifications" };
export const instant = false;

export default async function NotificationsPage() {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect("/");
  const [items, pref] = await Promise.all([listNotifications(user.id, 100), db.user.findUnique({ where: { id: user.id }, select: { notifyEmail: true } })]);
  const unread = items.filter((n) => !n.read).length;
  return (
    <>
      <PageHeader title="Notifications" />
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[14px] text-muted">{unread ? `${unread} new` : "You are all caught up."}</p>
          <div className="flex flex-wrap items-center gap-3">
            <form action={setEmailAction} className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-[14px] text-ink"><input type="checkbox" name="email" defaultChecked={pref?.notifyEmail ?? true} className="size-4" />Also email me the important ones</label>
              <button type="submit" className="h-9 rounded-control border border-line px-3 text-[14px] text-ink hover:bg-tint">Save</button>
            </form>
            {unread ? <form action={markAllReadAction}><button type="submit" className="h-9 rounded-control border border-line px-3 text-[14px] text-ink hover:bg-tint">Mark all as read</button></form> : null}
          </div>
        </div>
        <ul className="divide-y divide-line border-t border-line">
          {items.length ? items.map((n) => (
            <li key={n.id}>
              <Link href={n.href} className={`flex items-start gap-3 px-1 py-3.5 hover:bg-tint ${n.read ? "" : "bg-tint/50"}`}>
                <span aria-hidden className={`mt-2 size-2 shrink-0 rounded-full ${n.read ? "" : "bg-brand"}`} />
                <span className="min-w-0 flex-1"><span className="block text-[15px] text-ink">{n.title}</span>{n.body ? <span className="block text-[14px] text-muted">{n.body}</span> : null}</span>
                <time dateTime={n.at} className="shrink-0 text-[13px] text-muted">{new Date(n.at).toISOString().slice(0, 16).replace("T", " ")}</time>
              </Link>
            </li>
          )) : <li className="py-10 text-center text-[14px] text-muted">Nothing yet. Leave decisions, tasks, project invites, interviews, offers and payslips show up here.</li>}
        </ul>
      </Card>
    </>
  );
}
