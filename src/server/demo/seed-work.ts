// Sample projects for the demo company: a project mid-flight with a full board, a request waiting for the one-click Employee,
// one for the HR Admin to answer, a finished one and one on hold. Part of seedDemo, so it is rebuilt with the rest of the sample data.
import type { PrismaClient } from "@prisma/client";
import type { DateTime } from "luxon";

type TaskSeed = { title: string; description: string; to: string; by: string; reviewer: string; state: "ACTIVE" | "SUBMITTED" | "DONE"; started: boolean; dueIn: number; hours?: number; priority?: string; note?: string; review?: string };
type MemberSeed = { name: string; roleTitle?: string; state: "ACTIVE" | "INVITED"; message?: string };
type ProjectSeed = { name: string; description: string; goal: string; owner: string; state?: "ACTIVE" | "ON_HOLD" | "COMPLETED"; priority?: string; startAgo: number; dueIn: number; members: MemberSeed[]; tasks: TaskSeed[]; comments: { by: string; body: string; agoHours: number }[] };

const PROJECTS: ProjectSeed[] = [
  {
    name: "Client portal v2", owner: "Tanvir Ahmed", priority: "high", startAgo: 28, dueIn: 35,
    description: "Rebuild the client portal on the new design system: sign-in, project overview, invoices and file sharing. The old portal is slow and the clients keep telling us.",
    goal: "Launch to the first five clients with no open blocker, and cut the average page load under two seconds.",
    members: [
      { name: "Nusrat Jahan", roleTitle: "Frontend lead", state: "ACTIVE" }, { name: "Rafiq Hasan", roleTitle: "Backend", state: "ACTIVE" },
      { name: "Maliha Chowdhury", roleTitle: "QA", state: "ACTIVE" }, { name: "Zahid Hasan", roleTitle: "Design", state: "ACTIVE" },
      { name: "Sadia Islam", roleTitle: "Backend", state: "INVITED", message: "We need one more pair of hands on the invoices API." },
    ],
    tasks: [
      { title: "Build the sign-in and password reset screens", description: "Follow the Figma frames. Include the error states and the reset email flow.", to: "Nusrat Jahan", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "DONE", started: true, dueIn: -9, hours: 14, note: "Merged to main. Reset flow tested with the staging mailbox." },
      { title: "Invoices API: list, filter and export", description: "Endpoints for the invoice list with date and status filters, and a CSV export.", to: "Rafiq Hasan", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "DONE", started: true, dueIn: -4, hours: 10, priority: "high", note: "Deployed to staging. Docs are in the wiki." },
      { title: "Project overview page", description: "Timeline, current milestone and the latest three files for each project the client has with us.", to: "Nusrat Jahan", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "SUBMITTED", started: true, dueIn: 2, hours: 12, note: "Ready for review on the preview link. I left the empty state for you to check.", priority: "high" },
      { title: "Write the end-to-end test plan", description: "Cover sign-in, invoices and file sharing on desktop and phone. List the data each test needs.", to: "Maliha Chowdhury", by: "Tanvir Ahmed", reviewer: "Nusrat Jahan", state: "ACTIVE", started: true, dueIn: 5, hours: 8 },
      { title: "File sharing: upload with progress", description: "Drag and drop, a progress bar, and a clear message when a file is too large.", to: "Rafiq Hasan", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "ACTIVE", started: true, dueIn: -1, hours: 9 },
      { title: "Empty and error states for every screen", description: "One review pass over the designs for what the client sees when there is no data or something fails.", to: "Zahid Hasan", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "ACTIVE", started: false, dueIn: 8, hours: 6 },
      { title: "Performance budget and monitoring", description: "Set the page-load budget in CI and add the dashboard the team will watch after launch.", to: "Tanvir Ahmed", by: "Tanvir Ahmed", reviewer: "Nusrat Jahan", state: "ACTIVE", started: false, dueIn: 14, hours: 5 },
    ],
    comments: [
      { by: "Tanvir Ahmed", body: "Kick-off done. Board is set up. Please start your own tasks as soon as you pick them up so we can see where we are.", agoHours: 600 },
      { by: "Nusrat Jahan", body: "The overview page is in review. I would like a second opinion on the milestone timeline before we show clients.", agoHours: 20 },
      { by: "Zahid Hasan", body: "Final icons are in the Figma file under 'Portal v2 / Icons'.", agoHours: 6 },
    ],
  },
  {
    name: "Hiring drive: Q1", owner: "Rukhsana Parvin", priority: "normal", startAgo: 6, dueIn: 60,
    description: "Fill the three open roles by the end of Q1. Agree the interview panels, the scorecards and the offer ranges before the first round.",
    goal: "Three offers accepted by 31 March.",
    members: [
      { name: "Sajid Reza", roleTitle: "Pipeline owner", state: "ACTIVE" },
      { name: "Tanvir Ahmed", roleTitle: "Engineering interviewer", state: "INVITED", message: "You know the frontend role better than anyone. Can you take the technical rounds?" },
      { name: "Ishrat Karim", roleTitle: "Design interviewer", state: "INVITED", message: "We need you on the Product Designer panel." },
    ],
    tasks: [
      { title: "Agree the interview panels", description: "One panel per role with at least two interviewers each.", to: "Sajid Reza", by: "Rukhsana Parvin", reviewer: "Rukhsana Parvin", state: "SUBMITTED", started: true, dueIn: 3, hours: 3, note: "Draft panels are in the shared folder.", priority: "high" },
      { title: "Update the scorecard template", description: "Add a culture-add question and make the must-have criteria visible to every interviewer.", to: "Sajid Reza", by: "Rukhsana Parvin", reviewer: "Rukhsana Parvin", state: "ACTIVE", started: false, dueIn: 10, hours: 4 },
    ],
    comments: [{ by: "Rukhsana Parvin", body: "Two of the three interviewers are still to accept. I will chase them on Monday.", agoHours: 30 }],
  },
  {
    name: "Brand refresh", owner: "Ishrat Karim", priority: "normal", startAgo: 40, dueIn: 20,
    description: "Refresh our logo lockups, colour palette and slide template. Keep what clients already recognise.",
    goal: "One brand guide everyone uses, and the slide template adopted by Sales.",
    members: [{ name: "Zahid Hasan", roleTitle: "Visual design", state: "ACTIVE" }, { name: "Lamia Rahman", roleTitle: "Brand", state: "ACTIVE" }, { name: "Farzana Yeasmin", roleTitle: "Sales feedback", state: "ACTIVE" }],
    tasks: [
      { title: "Logo lockups and clear-space rules", description: "Horizontal, stacked and icon-only, with minimum sizes.", to: "Lamia Rahman", by: "Ishrat Karim", reviewer: "Ishrat Karim", state: "DONE", started: true, dueIn: -12, hours: 8, note: "Exported to the brand folder." },
      { title: "Slide template for Sales", description: "Title, section, two-column and data slides, with notes on when to use each.", to: "Zahid Hasan", by: "Ishrat Karim", reviewer: "Farzana Yeasmin", state: "SUBMITTED", started: true, dueIn: 1, hours: 10, note: "Template is attached to the shared deck." },
    ],
    comments: [],
  },
  {
    name: "Website audit", owner: "Tanvir Ahmed", state: "COMPLETED", startAgo: 70, dueIn: -20,
    description: "Review our own marketing site for broken links, accessibility problems and slow pages, and fix the worst ones.",
    goal: "Every page passes the accessibility check and loads in under three seconds.",
    members: [{ name: "Nusrat Jahan", roleTitle: "Accessibility", state: "ACTIVE" }, { name: "Imran Hossain", roleTitle: "Performance", state: "ACTIVE" }],
    tasks: [
      { title: "Fix the accessibility failures", description: "Work through the audit list, starting with contrast and missing labels.", to: "Nusrat Jahan", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "DONE", started: true, dueIn: -30, hours: 12, note: "All 23 items fixed and re-tested." },
      { title: "Speed up the three slowest pages", description: "Compress images and defer the scripts that are not needed on first paint.", to: "Imran Hossain", by: "Tanvir Ahmed", reviewer: "Tanvir Ahmed", state: "DONE", started: true, dueIn: -25, hours: 9, note: "Home page now loads in 1.8 seconds on a mid-range phone." },
    ],
    comments: [{ by: "Tanvir Ahmed", body: "Closing this one. Thank you both, the numbers speak for themselves.", agoHours: 500 }],
  },
  {
    name: "Office move planning", owner: "Amina Rahman", state: "ON_HOLD", startAgo: 15, dueIn: 90,
    description: "Plan the move to the bigger floor in Banani: layout, furniture, internet and the move weekend.",
    goal: "No lost working day on the move.",
    members: [{ name: "Habib Ullah", roleTitle: "Budget", state: "ACTIVE" }, { name: "Sumaiya Noor", roleTitle: "Logistics", state: "ACTIVE" }],
    tasks: [{ title: "Get three quotes for movers", description: "Compare price, insurance and weekend availability.", to: "Sumaiya Noor", by: "Amina Rahman", reviewer: "Amina Rahman", state: "ACTIVE", started: true, dueIn: 12, hours: 4 }],
    comments: [{ by: "Amina Rahman", body: "On hold until the landlord confirms the handover date.", agoHours: 72 }],
  },
];

export async function seedWork(client: PrismaClient, users: Map<string, string>, today: DateTime): Promise<void> {
  const id = (name: string) => { const v = users.get(name); if (!v) throw new Error(`Demo person missing: ${name}`); return v; };
  const day = (offset: number) => new Date(Date.UTC(today.year, today.month - 1, today.day + offset));
  const at = (offsetDays: number, hour = 11) => today.plus({ days: offsetDays }).set({ hour, minute: 0, second: 0, millisecond: 0 }).toJSDate();
  for (const p of PROJECTS) {
    const done = p.state === "COMPLETED";
    const project = await client.project.create({
      data: {
        name: p.name, description: p.description, goal: p.goal, ownerId: id(p.owner), state: p.state ?? "ACTIVE", priority: p.priority ?? "normal",
        startOn: day(-p.startAgo), dueOn: day(p.dueIn), completedAt: done ? at(p.dueIn - 2) : null, createdAt: at(-p.startAgo),
        members: { create: [
          { userId: id(p.owner), role: "LEAD", state: "ACTIVE", invitedById: id(p.owner), respondedAt: at(-p.startAgo), invitedAt: at(-p.startAgo) },
          ...p.members.map((m) => ({ userId: id(m.name), role: "MEMBER", roleTitle: m.roleTitle ?? null, state: m.state, message: m.message ?? null, invitedById: id(p.owner), invitedAt: at(m.state === "INVITED" ? -1 : -p.startAgo + 1), respondedAt: m.state === "ACTIVE" ? at(-p.startAgo + 1, 14) : null })),
        ] },
      },
      select: { id: true },
    });
    for (const t of p.tasks) {
      const created = at(-p.startAgo + 2);
      await client.workTask.create({
        data: {
          title: t.title, description: t.description, assignerId: id(t.by), assigneeId: id(t.to), reviewerId: id(t.reviewer), projectId: project.id, priority: t.priority ?? "normal",
          state: t.state, forced: t.to !== t.by, respondedAt: created, createdAt: created, dueOn: day(t.dueIn), estimateHours: t.hours ?? null,
          startedAt: t.started ? at(Math.min(t.dueIn - 3, -1)) : null,
          submittedAt: t.state === "ACTIVE" ? null : at(Math.min(t.dueIn - 1, -1), 16), submissionNote: t.note ?? null,
          completedAt: t.state === "DONE" ? at(Math.min(t.dueIn, -1), 17) : null, reviewNote: t.review ?? null,
        },
      });
    }
    for (const c of p.comments) await client.workComment.create({ data: { authorId: id(c.by), projectId: project.id, body: c.body, createdAt: today.minus({ hours: c.agoHours }).toJSDate() } });
  }
}
