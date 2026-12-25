"use server";

import { z } from "zod";
import { AiUnavailable } from "@/server/ai/client";
import { ask, type Turn } from "@/server/assistant/ask";
import { getSignedInUser } from "@/server/current-user";
import { emit } from "@/server/events";

export type AskState = { ok: true; text: string; used: string[] } | { ok: false; error: string };

const Input = z.object({
  question: z.string().trim().min(1).max(800),
  history: z.array(z.object({ role: z.enum(["USER", "ASSISTANT"]), text: z.string().max(3000) })).max(12),
});

// A few questions a minute per person, so one person cannot use up the daily AI allowance.
const recent = new Map<string, number[]>();
const DAY = 86_400_000;
const PER_DAY = { EMPLOYEE: 40, ADMIN: 120, SUPER_ADMIN: 120 } as const; // so one person cannot use up the company's whole AI allowance
function tooFast(userId: string, role: keyof typeof PER_DAY, now = Date.now()): "minute" | "day" | null {
  for (const [id, times] of recent) if (times.every((t) => now - t >= DAY)) recent.delete(id); // forget people who have gone quiet
  const hits = (recent.get(userId) ?? []).filter((t) => now - t < DAY);
  const lastMinute = hits.filter((t) => now - t < 60_000).length;
  if (lastMinute >= 8) return "minute";
  if (hits.length >= PER_DAY[role]) return "day";
  hits.push(now);
  recent.set(userId, hits);
  return null;
}

export async function askAssistant(raw: { question: string; history: Turn[] }): Promise<AskState> {
  const user = await getSignedInUser();
  if (!user) return { ok: false, error: "Please sign in again." };
  // A long conversation keeps working: only the latest turns are sent on to the model.
  const parsed = Input.safeParse({ question: raw?.question, history: Array.isArray(raw?.history) ? raw.history.slice(-10) : raw?.history });
  if (!parsed.success) return { ok: false, error: "Type a question of up to 800 characters." };
  const fast = tooFast(user.id, user.role);
  if (fast === "minute") return { ok: false, error: "You are asking very fast. Wait a moment." };
  if (fast === "day") return { ok: false, error: "You have used today's questions for the assistant. It resets tomorrow." };
  try {
    const a = await ask({ id: user.id, role: user.role, name: user.name }, parsed.data.question, parsed.data.history);
    // Company-wide lookups by an admin are recorded in the logbook (the tools used, never the question or the answer).
    if (a.used.length) await emit(user.id, "assistant.asked", "Assistant", user.id, { tools: a.used }).catch(() => undefined);
    return { ok: true, text: a.text, used: a.used };
  } catch (e) {
    if (e instanceof AiUnavailable) return { ok: false, error: "The assistant is unavailable right now (the AI service did not answer or today's allowance is used). Please try again later." };
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
