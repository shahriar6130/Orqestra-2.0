// Which events tell which people. One place, so it is easy to see (and change) who hears about what.
// Called from emit(); a failure here never stops the action that caused the event.
import { db } from "@/server/db";
import { notify } from "@/server/notifications";

type Ev = { actorId: string | null; verb: string; subjectType: string; subjectId: string; meta: unknown };
const m = (e: Ev) => (e.meta ?? {}) as Record<string, unknown>;
const not = (ids: (string | null | undefined)[], actor: string | null) => ids.filter((i): i is string => Boolean(i) && i !== actor);
const dateText = (d: Date) => d.toISOString().slice(0, 10);

async function admins(): Promise<string[]> {
  return (await db.user.findMany({ where: { active: true, role: { in: ["ADMIN", "SUPER_ADMIN"] } }, select: { id: true } })).map((u) => u.id);
}
const nameOf = async (id: string | null) => (id ? (await db.user.findUnique({ where: { id }, select: { name: true } }))?.name : null) ?? "Someone";

export async function notifyFromEvent(e: Ev): Promise<void> {
  const who = await nameOf(e.actorId);
  switch (e.verb) {
    case "leave.requested": {
      const r = await db.leaveRequest.findUnique({ where: { id: e.subjectId }, include: { employee: { select: { user: { select: { name: true } }, manager: { select: { userId: true } } } }, type: { select: { name: true } } } });
      if (!r) return;
      const to = not([r.employee.manager?.userId, ...(await admins())], e.actorId);
      await notify(to, { kind: "leave", title: `${r.employee.user.name} asked for ${r.days} day${r.days === 1 ? "" : "s"} of ${r.type.name.toLowerCase()}`, body: `${dateText(r.startDate)} to ${dateText(r.endDate)}`, href: "/leave/team", dedupe: `leave-req:${r.id}` });
      return;
    }
    case "leave.decided": {
      const r = await db.leaveRequest.findUnique({ where: { id: e.subjectId }, include: { employee: { select: { userId: true } }, type: { select: { name: true } } } });
      if (!r) return;
      await notify([r.employee.userId], { kind: "leave", title: `Your ${r.type.name.toLowerCase()} leave was ${r.state === "APPROVED" ? "approved" : "declined"}`, body: r.decisionNote ?? `${dateText(r.startDate)} to ${dateText(r.endDate)}`, href: "/leave", dedupe: `leave-dec:${r.id}:${r.state}`, email: true });
      return;
    }
    case "task.assigned": {
      const t = await db.workTask.findUnique({ where: { id: e.subjectId }, select: { id: true, title: true, assigneeId: true, state: true, dueOn: true } });
      if (t) await notify(not([t.assigneeId], e.actorId), { kind: "task", title: `${who} gave you a task: ${t.title}`, body: t.state === "PENDING_ACCEPT" ? "Accept or decline it." : t.dueOn ? `Due ${dateText(t.dueOn)}` : undefined, href: `/tasks/${t.id}`, dedupe: `task-assigned:${t.id}`, email: true });
      return;
    }
    case "task.responded": case "task.submitted": case "task.reviewed": {
      const t = await db.workTask.findUnique({ where: { id: e.subjectId }, select: { id: true, title: true, state: true, assignerId: true, assigneeId: true, reviewerId: true } });
      if (!t) return;
      const toAssignee = e.verb === "task.reviewed";
      const text = e.verb === "task.responded" ? `${who} ${t.state === "DECLINED" ? "declined" : "accepted"} “${t.title}”` : e.verb === "task.submitted" ? `${who} finished “${t.title}” and sent it for review` : `${who} reviewed “${t.title}”: ${t.state === "DONE" ? "approved" : "changes needed"}`;
      await notify(not(toAssignee ? [t.assigneeId] : [t.reviewerId ?? t.assignerId], e.actorId), { kind: "task", title: text, href: `/tasks/${t.id}`, dedupe: `${e.verb}:${t.id}:${t.state}` });
      return;
    }
    case "comment.added": {
      if (e.subjectType === "WorkTask") {
        const t = await db.workTask.findUnique({ where: { id: e.subjectId }, select: { id: true, title: true, assignerId: true, assigneeId: true } });
        if (t) await notify(not([t.assignerId, t.assigneeId], e.actorId), { kind: "task", title: `${who} commented on “${t.title}”`, href: `/tasks/${t.id}`, dedupe: `comment:${String(m(e).commentId)}` });
      } else {
        const p = await db.project.findUnique({ where: { id: e.subjectId }, select: { id: true, name: true, members: { where: { state: "ACTIVE" }, select: { userId: true } } } });
        if (p) await notify(not(p.members.map((x) => x.userId), e.actorId), { kind: "project", title: `${who} commented on the project ${p.name}`, href: `/projects/${p.id}`, dedupe: `comment:${String(m(e).commentId)}` });
      }
      return;
    }
    case "project.invited": {
      const p = await db.project.findUnique({ where: { id: e.subjectId }, select: { id: true, name: true, members: { where: { state: "INVITED", invitedAt: { gte: new Date(Date.now() - 60_000) } }, select: { userId: true } } } });
      if (p) await notify(not(p.members.map((x) => x.userId), e.actorId), { kind: "project", title: `${who} invited you to the project ${p.name}`, body: "Accept or decline.", href: `/projects/${p.id}`, dedupe: `invite:${p.id}:${Math.floor(Date.now() / 60_000)}`, email: true });
      return;
    }
    case "offer.submitted": {
      const o = await db.offer.findUnique({ where: { id: e.subjectId }, select: { applicationId: true, approvals: { where: { state: "PENDING" }, select: { approverId: true } } } });
      if (o) await notify(not(o.approvals.map((a) => a.approverId), e.actorId), { kind: "offer", title: `${who} asked you to approve a job offer`, href: `/hiring/applications/${o.applicationId}`, dedupe: `offer-approve:${e.subjectId}:${Math.floor(Date.now() / 60_000)}`, email: true });
      return;
    }
    case "offer.approval.decided": {
      const o = await db.offer.findUnique({ where: { id: e.subjectId }, select: { applicationId: true, createdById: true } });
      if (o) await notify(not([o.createdById], e.actorId), { kind: "offer", title: `${who} ${m(e).decision === "APPROVED" ? "approved" : "sent back"} your job offer`, href: `/hiring/applications/${o.applicationId}`, dedupe: `offer-dec:${e.subjectId}:${Math.floor(Date.now() / 60_000)}` });
      return;
    }
    case "interview.scheduled": {
      const iv = await db.interview.findUnique({ where: { id: String(m(e).interviewId) }, select: { interviewerIds: true, scheduledAt: true, applicationId: true, application: { select: { candidate: { select: { name: true } }, job: { select: { title: true } } } } } });
      if (iv) await notify(not(iv.interviewerIds, e.actorId), { kind: "interview", title: `You are interviewing ${iv.application.candidate.name} for ${iv.application.job.title}`, body: iv.scheduledAt.toISOString().replace("T", " ").slice(0, 16) + " UTC", href: `/portal/interviews/${String(m(e).interviewId)}`, dedupe: `interview:${String(m(e).interviewId)}`, email: true });
      return;
    }
    case "ai_interview.completed":
    case "application.created": {
      const a = await db.application.findUnique({ where: { id: e.subjectId }, select: { id: true, candidate: { select: { name: true } }, job: { select: { title: true } } } });
      if (!a) return;
      const done = e.verb === "ai_interview.completed";
      await notify(not(await admins(), e.actorId), { kind: "hiring", title: done ? `${a.candidate.name} finished the AI interview for ${a.job.title}` : `New application: ${a.candidate.name} for ${a.job.title}`, href: `/hiring/applications/${a.id}`, dedupe: `${e.verb}:${a.id}` });
      return;
    }
    case "interview.slot_chosen": {
      const a = await db.application.findUnique({ where: { id: e.subjectId }, select: { id: true, candidate: { select: { name: true } }, job: { select: { title: true } } } });
      if (a) await notify([String(m(e).requestedById)], { kind: "interview", title: `${a.candidate.name} chose an interview time for ${a.job.title}`, body: String(m(e).at ?? "").replace("T", " ").slice(0, 16) + " UTC", href: `/hiring/applications/${a.id}`, dedupe: `slot:${String(m(e).requestId)}`, email: true });
      return;
    }
    case "offer.signed": {
      const a = await db.application.findUnique({ where: { id: String(m(e).applicationId) }, select: { id: true, candidate: { select: { name: true } }, job: { select: { title: true } } } });
      if (a) await notify(await admins(), { kind: "offer", title: `${a.candidate.name} ${m(e).decision === "ACCEPTED" ? "accepted" : "declined"} the offer for ${a.job.title}`, href: `/hiring/applications/${a.id}`, dedupe: `offer-signed:${e.subjectId}`, email: true });
      return;
    }
    case "salary.decided": {
      const r = await db.salaryRevision.findUnique({ where: { id: e.subjectId }, select: { state: true, employee: { select: { userId: true } } } });
      if (r?.state === "APPROVED") await notify(not([r.employee.userId], e.actorId), { kind: "salary", title: "Your pay was updated", body: "See the new package under Salary.", href: "/salary", dedupe: `salary:${e.subjectId}` });
      return;
    }
    case "advance.requested":
      await notify(not(await admins(), e.actorId), { kind: "salary", title: `${who} asked for a salary advance`, href: "/salary/advances", dedupe: `adv-req:${e.subjectId}` });
      return;
    case "advance.decided": {
      const a = await db.salaryAdvance.findUnique({ where: { id: e.subjectId }, select: { state: true, employee: { select: { userId: true } } } });
      if (a && a.state !== "REQUESTED" && a.state !== "CANCELLED") await notify(not([a.employee.userId], e.actorId), { kind: "salary", title: `Your salary advance was ${a.state.toLowerCase()}`, href: "/salary/advances", dedupe: `adv-dec:${e.subjectId}:${a.state}`, email: true });
      return;
    }
    case "payroll.decided": {
      const run = await db.payrollRun.findUnique({ where: { id: e.subjectId }, select: { month: true, state: true, payslips: { select: { id: true, employee: { select: { userId: true } } } } } });
      if (run?.state === "PAID") await Promise.all(run.payslips.map((p) => notify([p.employee.userId], { kind: "salary", title: `Your payslip for ${run.month} is ready`, href: `/salary/payslips/${p.id}`, dedupe: `payslip:${p.id}`, email: true })));
      return;
    }
    default:
  }
}
