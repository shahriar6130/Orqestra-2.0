"use server";
import { revalidatePath } from "next/cache";
import { getSignedInUser } from "@/server/current-user";
import { markRead, setNotifyEmail } from "@/server/notifications";

export async function markAllReadAction(): Promise<void> {
  const user = await getSignedInUser();
  if (!user) return;
  await markRead(user.id);
  revalidatePath("/notifications");
}

export async function setEmailAction(form: FormData): Promise<void> {
  const user = await getSignedInUser();
  if (!user) return;
  await setNotifyEmail(user.id, form.get("email") === "on");
  revalidatePath("/notifications");
}
