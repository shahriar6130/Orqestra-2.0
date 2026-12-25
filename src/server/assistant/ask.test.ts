import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AssistantIn, AssistantOut } from "@/server/ai/schemas";
import { mockAssistant, nameIn } from "@/server/ai/providers/mock-assistant";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({ db: {} }));
vi.mock("@/server/events", () => ({ emit: vi.fn() }));

import { ask } from "./ask";
import { ALL_TOOLS, runTool, toolCatalog, toolsFor } from "./tools";

const emp = { id: "u1", role: "EMPLOYEE" as const, name: "Eva Employee" };
const admin = { id: "u2", role: "ADMIN" as const, name: "Hana HR" };

describe("tools by role", () => {
  it("gives an employee only their own data and public company information", () => {
    expect(toolsFor("EMPLOYEE").map((t) => t.name).sort()).toEqual(["company_info", "my_attendance", "my_leave", "my_profile", "my_tasks"]);
    expect(toolCatalog("EMPLOYEE").every((t) => !t.name.includes("employee_report"))).toBe(true);
  });
  it("adds the company-wide lookups for HR Admin and Super Admin", () => {
    for (const role of ["ADMIN", "SUPER_ADMIN"] as const) {
      const names = toolsFor(role).map((t) => t.name);
      for (const n of ["company_overview", "find_employee", "employee_report", "team_attendance", "leave_requests", "tasks_overview", "hiring_overview", "exit_cases"]) expect(names).toContain(n);
    }
  });
  it("every tool is read-only: none is named like an action", () => {
    expect(toolsFor("SUPER_ADMIN").every((t) => !/^(create|update|delete|approve|send|set|cancel)/.test(t.name))).toBe(true);
  });
});

describe("ask loop", () => {
  let calls: AssistantIn[];
  beforeEach(() => { calls = []; });

  it("runs a tool the model asks for, then returns its answer", async () => {
    const run = async (i: AssistantIn): Promise<AssistantOut> => { calls.push(i); return i.results.length ? { action: "answer", answer: `Done: ${i.results[0].tool}` } : { action: "tool", tool: "company_info", args: {} }; };
    const tool = toolsFor("EMPLOYEE").find((t) => t.name === "company_info")!;
    const spy = vi.spyOn(tool, "run").mockResolvedValue({ summary: "Work starts at 09:00." });
    const a = await ask(emp, "when does work start?", [], run);
    expect(a.text).toBe("Done: company_info");
    expect(a.used).toEqual(["company_info"]);
    expect(calls[1].results[0].summary).toBe("Work starts at 09:00.");
    spy.mockRestore();
  });

  it("never runs a tool the person may not use, even if the model asks for it", async () => {
    const forbidden = toolsFor("SUPER_ADMIN").find((t) => t.name === "company_overview")!;
    const spy = vi.spyOn(forbidden, "run");
    const run = async (i: AssistantIn): Promise<AssistantOut> => (i.results.length ? { action: "answer", answer: "I cannot show that." } : { action: "tool", tool: "company_overview", args: {} });
    const a = await ask(emp, "how many people work here?", [], run);
    expect(spy).not.toHaveBeenCalled();
    expect(a.used).toEqual([]);
    expect(calls).toHaveLength(0);
    spy.mockRestore();
  });

  it("stops after four steps and reports what it found", async () => {
    const tool = toolsFor("EMPLOYEE").find((t) => t.name === "my_leave")!;
    vi.spyOn(tool, "run").mockResolvedValue({ summary: "Casual: 8 of 10 days left." });
    const run = async (): Promise<AssistantOut> => ({ action: "tool", tool: "my_leave", args: {} });
    const a = await ask(emp, "leave?", [], run);
    expect(a.text).toContain("Casual: 8 of 10 days left.");
  });

  it("passes the role and only that role's tools to the model", async () => {
    const run = async (i: AssistantIn): Promise<AssistantOut> => { calls.push(i); return { action: "answer", answer: "ok" }; };
    await ask(emp, "hi", [], run);
    expect(calls[0].user.role).toBe("EMPLOYEE");
    expect(calls[0].tools.map((t) => t.name)).not.toContain("team_attendance");
    await ask(admin, "hi", [], run);
    expect(calls[1].tools.map((t) => t.name)).toContain("team_attendance");
  });
});

const baseIn = (role: AssistantIn["user"]["role"], question: string, results: AssistantIn["results"] = []): AssistantIn => ({
  question, history: [], user: { name: "X", role }, today: "2026-12-23", tools: toolCatalog(role), results,
});

describe("offline assistant", () => {
  it("routes an employee's leave question to their own leave", () => {
    expect(mockAssistant(baseIn("EMPLOYEE", "How many leave days do I have left?"))).toMatchObject({ action: "tool", tool: "my_leave" });
  });
  it("routes an admin's question about lateness to team attendance, and an employee's to their own", () => {
    expect(mockAssistant(baseIn("ADMIN", "Who is late today?"))).toMatchObject({ action: "tool", tool: "team_attendance" });
    expect(mockAssistant(baseIn("EMPLOYEE", "Was I late today?"))).toMatchObject({ action: "tool", tool: "my_attendance" });
  });
  it("sends an employee asking about the whole company to the help text, not to admin tools", () => {
    const out = mockAssistant(baseIn("EMPLOYEE", "Show pending leave requests for everyone"));
    expect(out.action).toBe("answer");
  });
  it("looks up a named person for an admin", () => {
    expect(mockAssistant(baseIn("ADMIN", "How is Amina Rahman doing on attendance?"))).toMatchObject({ action: "tool", tool: "employee_report", args: { q: "Amina Rahman" } });
  });
  it("answers with the lookup results", () => {
    const out = mockAssistant(baseIn("EMPLOYEE", "my leave", [{ tool: "my_leave", args: {}, summary: "Casual: 8 of 10 days left." }]));
    expect(out).toEqual({ action: "answer", answer: "Casual: 8 of 10 days left." });
  });
  it("does not answer an employee's \"who ...\" question about other people with their own data", () => {
    expect(mockAssistant(baseIn("EMPLOYEE", "Who is late today?")).action).toBe("answer");
    expect(mockAssistant(baseIn("EMPLOYEE", "Who is my manager?"))).toMatchObject({ action: "tool", tool: "my_profile" });
  });
  it("refuses requests to change things", () => {
    const out = mockAssistant(baseIn("ADMIN", "Approve all pending leave"));
    expect(out.action).toBe("answer");
    expect(out.answer).toMatch(/only look things up/);
  });
  it("finds a name in the question", () => {
    expect(nameIn("What is Sara Khan's title?")).toBe("Sara Khan");
    expect(nameIn("who is Sara Khan")).toBe("Sara Khan");
    expect(nameIn("who is late today")).toBe("");
  });
});

describe("an employee never gets company or admin information", () => {
  it("every admin tool refuses an employee even when called directly", async () => {
    for (const t of ALL_TOOLS.filter((x) => x.admin)) {
      const spy = vi.spyOn(t, "run");
      await expect(runTool(t, {}, emp)).rejects.toThrow();
      expect(spy).not.toHaveBeenCalled();
      spy.mockRestore();
    }
  });
  it("the employee's tool list contains only own-data tools and public company information", () => {
    expect(toolsFor("EMPLOYEE").every((t) => !t.admin)).toBe(true);
    expect(toolCatalog("EMPLOYEE").map((t) => t.name).sort()).toEqual(["company_info", "my_attendance", "my_leave", "my_profile", "my_tasks"]);
  });
  it("a model that tries every admin tool on an employee gets nothing back from any of them", async () => {
    const adminNames = ALL_TOOLS.filter((t) => t.admin).map((t) => t.name);
    const spies = ALL_TOOLS.filter((t) => t.admin).map((t) => vi.spyOn(t, "run"));
    let i = 0;
    const run = async (inp: AssistantIn): Promise<AssistantOut> => (i < adminNames.length ? { action: "tool", tool: adminNames[i++], args: { q: "Amina" } } : { action: "answer", answer: `leaked? ${inp.results.map((r) => r.summary).join("|")}` });
    const a = await ask(emp, "show me everything about the company", [], run);
    expect(spies.every((s) => s.mock.calls.length === 0)).toBe(true);
    expect(a.used).toEqual([]);
    spies.forEach((s) => s.mockRestore());
  });
});
