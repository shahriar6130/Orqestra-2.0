// Organisation policy and holidays (Plan 4.1, 6.1, FR-M1-07). Owner: Person A.
// Interface frozen for Person B (task_distribution section 4): getPolicy() and getHolidaySet().
import { DEFAULT_POLICY, type Policy } from "@/lib/hr-policy";
import { PolicySchema, type PolicyInput } from "@/lib/policy-schema";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { emit } from "@/server/events";
import { requireRole } from "@/server/guard";
import { forget, remember } from "@/server/memo";
import { getWorkspace } from "@/server/workspace";

export const DEFAULT_AI_CAP = 200;

export class PolicyError extends Error {
  constructor(message: string, readonly fieldErrors: Record<string, string> = {}) {
    super(message);
  }
}

/** The organisation's work policy, or the defaults before setup. */
export function getPolicy(): Promise<Policy> {
  return remember(`policy:${getWorkspace()}`, 15_000, async () => {
    const row = await db.orgPolicy.findFirst();
    if (!row) return DEFAULT_POLICY;
    return { timezone: row.timezone, workStart: row.workStart, graceMinutes: row.graceMinutes, standardHours: row.standardHours, weekendDays: row.weekendDays };
  });
}

/** The policy plus the AI daily cap, for the settings page. */
export async function getPolicyForEdit(): Promise<PolicyInput> {
  const row = await db.orgPolicy.findFirst();
  return {
    ...(await getPolicy()),
    aiDailyCallCap: row?.aiDailyCallCap ?? DEFAULT_AI_CAP,
  };
}

/** ISO dates (YYYY-MM-DD) of holidays. */
export async function getHolidaySet(): Promise<Set<string>> {
  const days = await remember(`holidays:${getWorkspace()}`, 15_000, async () => (await db.holiday.findMany({ select: { date: true } })).map((r) => r.date.toISOString().slice(0, 10)));
  return new Set(days);
}

export async function listHolidays() {
  const rows = await db.holiday.findMany({ orderBy: { date: "asc" } });
  return rows.map((r) => ({ id: r.id, name: r.name, date: r.date.toISOString().slice(0, 10) }));
}

export async function updatePolicy(raw: unknown): Promise<void> {
  const actor = await requireRole(...rolesFor("settings.edit"));
  const input = raw && typeof raw === "object" ? raw : {};
  const parsed = PolicySchema.safeParse(actor.role === "SUPER_ADMIN" ? raw : { ...input, aiDailyCallCap: DEFAULT_AI_CAP });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const i of parsed.error.issues) fieldErrors[String(i.path[0])] ??= i.message;
    throw new PolicyError("Check the highlighted fields.", fieldErrors);
  }
  const row = await db.orgPolicy.findFirst({ select: { id: true } });
  if (!row) throw new PolicyError("The company is not set up yet.");
  const { aiDailyCallCap, ...workPolicy } = parsed.data;
  const data = actor.role === "SUPER_ADMIN" ? { ...workPolicy, aiDailyCallCap } : workPolicy;
  await db.orgPolicy.update({ where: { id: row.id }, data });
  forget("policy:");
  await emit(actor.id, "settings.updated", "OrgPolicy", row.id, { fields: Object.keys(data) });
}

export async function addHoliday(name: string, isoDate: string): Promise<void> {
  const actor = await requireRole(...rolesFor("settings.edit"));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || Number.isNaN(Date.parse(isoDate))) throw new PolicyError("Choose a valid date.");
  if (name.trim().length < 2) throw new PolicyError("Enter a name for the holiday.");
  const date = new Date(`${isoDate}T00:00:00Z`);
  const row = await db.holiday.upsert({ where: { date }, update: { name: name.trim() }, create: { date, name: name.trim() } });
  forget("holidays:");
  await emit(actor.id, "settings.updated", "Holiday", row.id, { added: isoDate });
}

export async function removeHoliday(id: string): Promise<void> {
  const actor = await requireRole(...rolesFor("settings.edit"));
  await db.holiday.delete({ where: { id } });
  forget("holidays:");
  await emit(actor.id, "settings.updated", "Holiday", id, { removed: true });
}
