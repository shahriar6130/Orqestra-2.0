import { redirect } from "next/navigation";
import { connection } from "next/server";
import { can } from "@/lib/roles";
import { getSignedInUser } from "@/server/current-user";
import { staffEntry } from "@/lib/site-hosts";

export const instant = false;

export default async function LeavePage() {
  await connection();
  const user = await getSignedInUser();
  if (!user) redirect(staffEntry());
  redirect(can("leave.decide", user.role) ? "/leave/team" : "/portal/leave");
}
