"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Forbidden } from "@/server/guard";
import { MessageError, sendMessage, startConversation } from "@/server/messages";

export type SendState = { error?: string; sent?: number };

export async function sendMessageAction(conversationId: string, prev: SendState, form: FormData): Promise<SendState> {
  try {
    await sendMessage(conversationId, form.get("body"));
  } catch (error) {
    if (error instanceof MessageError) return { ...prev, error: error.message };
    if (error instanceof Forbidden) return { ...prev, error: "Sign in again to send messages." };
    throw error;
  }
  revalidatePath("/inbox");
  return { sent: (prev.sent ?? 0) + 1 };
}

export async function startConversationAction(form: FormData): Promise<void> {
  let id: string;
  try {
    id = await startConversation(String(form.get("to") ?? ""));
  } catch (error) {
    if (error instanceof MessageError || error instanceof Forbidden) redirect("/inbox");
    throw error;
  }
  redirect(`/inbox?c=${id}`);
}
