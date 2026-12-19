// Audit log reads (FR-M1-08). Owner: Person A. Admin and Owner only.
import { ACTIVITY_CATEGORIES, describeActivity, subjectLabel, verbsInCategory, type ActivityCategory } from "@/lib/activity-labels";
import { rolesFor } from "@/lib/roles";
import { db } from "@/server/db";
import { requireRole } from "@/server/guard";

export type AuditFilter = { category?: string; actor?: string; from?: string; to?: string; page?: number };
const isCategory = (v: unknown): v is ActivityCategory => typeof v === "string" && Object.hasOwn(ACTIVITY_CATEGORIES, v);
export const AUDIT_PAGE_SIZE = 50;

export async function listAudit(f: AuditFilter) {
  await requireRole(...rolesFor("audit.view"));
  const where = {
    subjectType: { not: "Logbook" },
    ...(isCategory(f.category) ? { verb: { in: verbsInCategory(f.category) } } : {}),
    ...(f.actor ? { actorId: f.actor } : {}),
    ...(f.from || f.to
      ? { at: { ...(f.from ? { gte: new Date(`${f.from}T00:00:00+06:00`) } : {}), ...(f.to ? { lte: new Date(`${f.to}T23:59:59+06:00`) } : {}) } }
      : {}),
  };
  const page = Math.max(1, f.page ?? 1);
  const [rows, total, actors] = await Promise.all([
    db.event.findMany({ where, orderBy: { at: "desc" }, take: AUDIT_PAGE_SIZE, skip: (page - 1) * AUDIT_PAGE_SIZE, include: { actor: { select: { name: true } } } }),
    db.event.count({ where }),
    db.user.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    total,
    page,
    pages: Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE)),
    actors,
    rows: rows.map((r) => ({ id: r.id, at: r.at.toISOString(), actor: r.actor?.name ?? "System", action: describeActivity(r.verb).text, about: subjectLabel(r.subjectType) })),
  };
}
