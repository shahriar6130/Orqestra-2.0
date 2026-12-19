"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Forbidden } from "@/server/guard";
import { composeMail, markUnread, MailError, moveMail, type Folder } from "@/server/mailbox";

export type SendState = { error?: string };

export async function sendMailAction(replyToId: string | null, _prev: SendState, form: FormData): Promise<SendState> {
  let id: string;
  try {
    id = await composeMail({ to: form.getAll("to"), cc: form.getAll("cc"), subject: form.get("subject"), body: form.get("body"), replyToId });
  } catch (error) {
    if (error instanceof MailError) return { error: error.message };
    if (error instanceof Forbidden) return { error: "Sign in again to send mail." };
    throw error;
  }
  revalidatePath("/inbox");
  redirect(`/inbox?f=sent&m=${id}`);
}

export async function moveMailAction(id: string, to: "inbox" | "archive" | "trash", back: Folder): Promise<void> {
  await moveMail(id, to);
  revalidatePath("/inbox");
  redirect(`/inbox?f=${back}`);
}

export async function markUnreadAction(id: string, back: Folder): Promise<void> {
  await markUnread(id);
  revalidatePath("/inbox");
  redirect(`/inbox?f=${back}`);
}
