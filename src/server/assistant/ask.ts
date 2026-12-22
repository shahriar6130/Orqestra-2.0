// One question to the assistant. A short loop: the model either asks for one read-only lookup or answers. The lookups run
// as the signed-in person, so what comes back is exactly what that person may see in the app, never more.
import { runTask } from "@/server/ai/client";
import type { AssistantIn, AssistantOut } from "@/server/ai/schemas";
import { ALL_TOOLS, runTool, toolCatalog, toolsFor, type Actor } from "./tools";

export const MAX_STEPS = 4;
const MAX_DATA_CHARS = 5000;

export type Turn = { role: "USER" | "ASSISTANT"; text: string };
export type Answer = { text: string; used: string[] };

type Run = (input: AssistantIn) => Promise<AssistantOut>;
const defaultRun: Run = (input) => runTask<AssistantOut>("assistant", input);

export async function ask(actor: Actor, question: string, history: Turn[], run: Run = defaultRun, now = new Date()): Promise<Answer> {
  const allowed = new Map(toolsFor(actor.role).map((t) => [t.name, t]));
  const results: AssistantIn["results"] = [];
  const used: string[] = [];
  const base = {
    question: question.trim().slice(0, 800),
    history: history.slice(-8).map((h) => ({ role: h.role, text: h.text.slice(0, 1500) })),
    user: { name: actor.name, role: actor.role },
    today: now.toISOString().slice(0, 10),
    tools: toolCatalog(actor.role),
  };
  for (let step = 0; step < MAX_STEPS; step += 1) {
    const out = await run({ ...base, results });
    if (out.action === "answer" && out.answer?.trim()) return { text: out.answer.trim(), used };
    const tool = out.action === "tool" && out.tool ? allowed.get(out.tool) : undefined;
    if (!tool) {
      // The model asked for something it may not use. It is told so and gets one more try; it never runs.
      results.push({ tool: out.tool ?? "unknown", args: {}, summary: "That tool does not exist or you may not use it. Use one from the tools list, or answer." });
      continue;
    }
    const args = (out.args ?? {}) as Record<string, unknown>;
    try {
      const r = await runTool(tool, args, actor);
      used.push(tool.name);
      results.push({ tool: tool.name, args, summary: r.summary.slice(0, 3000), ...(r.data === undefined ? {} : { data: JSON.stringify(r.data).length <= MAX_DATA_CHARS ? r.data : undefined }) });
    } catch (e) {
      results.push({ tool: tool.name, args, summary: e instanceof Error && e.name === "Forbidden" ? "You are not allowed to see that." : "That lookup failed." });
    }
  }
  // Out of steps: say what was found.
  const found = results.filter((r) => used.includes(r.tool)).map((r) => r.summary);
  return { text: found.length ? found.join("\n\n") : "I could not work that out. Try asking in a different way.", used };
}

export { ALL_TOOLS };
