// Issue #43: the activity feed reads as sentences ("Samrat approved a leave request"), grouped
// into a few categories, instead of showing raw event names and record id fragments.
export const ACTIVITY_CATEGORIES = {
  access: "Sign-ins and access",
  people: "People and departments",
  time: "Attendance and leave",
  hiring: "Hiring",
  exit: "Exits",
  agents: "Agents",
  work: "Tasks",
  company: "Company settings and data",
} as const;
export type ActivityCategory = keyof typeof ACTIVITY_CATEGORIES;

export const ACTIVITY: Record<string, { text: string; category: ActivityCategory }> = {
  "user.invited": { text: "invited someone to Orqestra", category: "access" },
  "user.signed_in": { text: "signed in", category: "access" },
  "user.deactivated": { text: "deactivated an account", category: "access" },
  "user.reactivated": { text: "reactivated an account", category: "access" },
  "user.reset_requested": { text: "requested a password reset", category: "access" },
  "user.password_reset": { text: "chose a new password", category: "access" },
  "user.oidc_linked": { text: "linked single sign-on", category: "access" },
  "employee.created": { text: "added an employee", category: "people" },
  "employee.updated": { text: "updated an employee or department", category: "people" },
  "attendance.checked_in": { text: "checked in", category: "time" },
  "attendance.checked_out": { text: "checked out", category: "time" },
  "leave.requested": { text: "asked for leave", category: "time" },
  "leave.decided": { text: "decided a leave request", category: "time" },
  "leave.cancelled": { text: "cancelled a leave request", category: "time" },
  "job.created": { text: "created a job", category: "hiring" },
  "job.updated": { text: "edited a job", category: "hiring" },
  "job.published": { text: "published a job", category: "hiring" },
  "candidate.registered": { text: "created a Jobs account", category: "hiring" },
  "candidate.updated": { text: "edited a website visitor’s contact details", category: "hiring" },
  "ai_interview.started": { text: "started a written AI interview", category: "hiring" },
  "ai_interview.completed": { text: "finished a written AI interview", category: "hiring" },
  "application.created": { text: "received an application", category: "hiring" },
  "application.stage_changed": { text: "moved a candidate to another stage", category: "hiring" },
  "interview.scheduled": { text: "scheduled an interview", category: "hiring" },
  "scorecard.added": { text: "added an interview scorecard", category: "hiring" },
  "document.uploaded": { text: "uploaded a candidate document", category: "hiring" },
  "document.text_added": { text: "added candidate text", category: "hiring" },
  "evaluation.created": { text: "ran an AI evaluation", category: "hiring" },
  "evaluation.criterion.verified": { text: "verified an evaluation criterion", category: "hiring" },
  "offer.created": { text: "drafted an offer", category: "hiring" },
  "offer.updated": { text: "edited an offer", category: "hiring" },
  "offer.submitted": { text: "submitted an offer for approval", category: "hiring" },
  "offer.approval.decided": { text: "decided on an offer approval", category: "hiring" },
  "offer.sent": { text: "sent an offer", category: "hiring" },
  "offer.accepted": { text: "recorded an accepted offer", category: "hiring" },
  "offer.declined": { text: "recorded a declined offer", category: "hiring" },
  "consent.granted": { text: "recorded candidate consent", category: "hiring" },
  "consent.withdrawn": { text: "recorded withdrawn consent", category: "hiring" },
  "exit.opened": { text: "opened an exit case", category: "exit" },
  "exit.task.updated": { text: "updated an exit task", category: "exit" },
  "exit.successor.accepted": { text: "accepted a handover", category: "exit" },
  "exit.closed": { text: "closed an exit case", category: "exit" },
  "agent.compiled": { text: "built an agent from a request", category: "agents" },
  "agent.published": { text: "published an agent", category: "agents" },
  "agent.run": { text: "ran an agent", category: "agents" },
  "assistant.asked": { text: "asked the assistant", category: "agents" },
  "agent.proposal.created": { text: "received an agent proposal", category: "agents" },
  "agent.proposal.decided": { text: "decided an agent proposal", category: "agents" },
  "briefing.sent": { text: "sent the weekly briefing", category: "agents" },
  "task.assigned": { text: "assigned a task", category: "work" },
  "task.responded": { text: "answered a task", category: "work" },
  "task.submitted": { text: "submitted a task for review", category: "work" },
  "task.reviewed": { text: "reviewed a task", category: "work" },
  "task.started": { text: "started working on a task", category: "work" },
  "project.created": { text: "started a project", category: "work" },
  "project.invited": { text: "invited someone to a project", category: "work" },
  "project.responded": { text: "answered a project request", category: "work" },
  "project.updated": { text: "changed a project", category: "work" },
  "project.member_removed": { text: "removed someone from a project", category: "work" },
  "comment.added": { text: "commented on a project or task", category: "work" },
  "announcement.published": { text: "published an announcement", category: "company" },
  "announcement.submitted": { text: "submitted an announcement for approval", category: "company" },
  "announcement.decided": { text: "decided on an announcement", category: "company" },
  "settings.updated": { text: "changed company settings", category: "company" },
  "organisation.setup": { text: "set up the company", category: "company" },
  "data.exported": { text: "exported data", category: "company" },
  "data.anonymised": { text: "anonymised a candidate's data", category: "company" },
  "retention.run": { text: "ran data retention", category: "company" },
};

export function describeActivity(verb: string): { text: string; category: ActivityCategory | null } {
  const known = ACTIVITY[verb];
  if (known) return known;
  const words = verb.replace(/[._]+/g, " ").trim();
  return { text: words ? words.charAt(0).toLowerCase() + words.slice(1) : "did something", category: null };
}

export const verbsInCategory = (category: ActivityCategory): string[] => Object.entries(ACTIVITY).filter(([, v]) => v.category === category).map(([k]) => k);

const SUBJECTS: Record<string, string> = {
  User: "Account", Employee: "Employee", Department: "Department", Attendance: "Attendance", LeaveRequest: "Leave request", LeaveType: "Leave types",
  Holiday: "Holidays", OrgPolicy: "Work policy", Organisation: "Company", Settings: "Settings", Job: "Job", Application: "Application", Candidate: "Candidate",
  Document: "Document", Offer: "Offer", ExitCase: "Exit case", ExitTask: "Exit task", AgentProposal: "Agent proposal", AgentVersion: "Agent", AgentRun: "Agent run",
  Retention: "Retention", Interview: "Interview", Announcement: "Announcement", WorkTask: "Task",
};
export const subjectLabel = (type: string): string => SUBJECTS[type] ?? type.replace(/([a-z])([A-Z])/g, "$1 $2");