"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Forbidden } from "@/server/guard";
import { deleteConversation, MessageError, sendMessage } from "@/server/messages";

export type SendState = { error?: string; sent?: number };

/** Replies inside an open conversation. */
export async function replyAction(threadId: string, prev: SendState, form: FormData): Promise<SendState> {
  try { await sendMessage({ threadId, body: form.get("body") }); }
  catch (error) {
    if (error instanceof MessageError) return { error: error.message, sent: prev.sent };
    if (error instanceof Forbidden) return { error: "Sign in again to send messages.", sent: prev.sent };
    throw error;
  }
  revalidatePath("/inbox");
  return { sent: (prev.sent ?? 0) + 1 };
}

/** Starts a conversation with the chosen people, then opens it. */
export async function newMessageAction(_prev: SendState, form: FormData): Promise<SendState> {
  let threadId: string;
  try { threadId = await sendMessage({ to: form.getAll("to"), body: form.get("body") }); }
  catch (error) {
    if (error instanceof MessageError) return { error: error.message };
    if (error instanceof Forbidden) return { error: "Sign in again to send messages." };
    throw error;
  }
  revalidatePath("/inbox");
  redirect(`/inbox?c=${threadId}`);
}

export async function deleteConversationAction(threadId: string): Promise<void> {
  await deleteConversation(threadId);
  revalidatePath("/inbox");
  redirect("/inbox");
}
