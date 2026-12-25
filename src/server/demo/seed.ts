// Demo company data ("Brightwave Studio"). Owner: Person A.
// Deterministic (seeded generator), dated relative to today in Dhaka, so the
// dashboard is always populated. Writes only through the client it is given,
// which must point at the demo database.
import { seedHiringEvidence } from "@/server/demo/seed-hiring";
import { seedNotifications } from "@/server/demo/seed-notify";
import { seedPay } from "@/server/demo/seed-pay";
import { seedWork } from "@/server/demo/seed-work";
import type { PrismaClient } from "@prisma/client";
import { DateTime } from "luxon";

const ZONE = "Asia/Dhaka";
export const DEMO_OWNER_EMAIL = "amina.rahman@brightwave.example";

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEPTS: { name: string; titles: string[]; people: string[] }[] = [
  {
    name: "Engineering",
    titles: ["Engineering Manager", "Senior Engineer", "Software Engineer", "Software Engineer", "Software Engineer", "QA Engineer"],
    people: ["Tanvir Ahmed", "Nusrat Jahan", "Rafiq Hasan", "Sadia Islam", "Imran Hossain", "Maliha Chowdhury", "Fahim Khan", "Tasnim Akter", "Arif Mahmud", "Shirin Sultana", "Kabir Uddin", "Rumana Begum"],
  },
  { name: "Design", titles: ["Design Lead", "Product Designer", "Brand Designer", "UX Researcher"], people: ["Ishrat Karim", "Zahid Hasan", "Lamia Rahman", "Nabil Sarker", "Tahmina Haque"] },
  { name: "Sales", titles: ["Head of Sales", "Account Executive", "Sales Executive", "Business Development"], people: ["Sohel Rana", "Farzana Yeasmin", "Mehedi Hasan", "Anika Tabassum", "Rashed Khan", "Jannat Ara", "Shakib Anwar", "Moumita Das"] },
  { name: "Operations", titles: ["Operations Manager", "Finance Officer", "Office Coordinator", "Procurement Officer"], people: ["Amina Rahman", "Habib Ullah", "Sumaiya Noor", "Redwan Alam", "Nasrin Akhter", "Parvez Mia"] },
  { name: "People", titles: ["Head of People", "HR Executive", "Talent Partner", "Recruiter"], people: ["Rukhsana Parvin", "Tariq Aziz", "Mitu Kabir", "Sajid Reza", "Dilruba Yasmin", "Kamrul Islam", "Priya Das", "Jubayer Ahmed", "Nabila Karim"] },
];

type Person = { name: string; email: string; dept: string; title: string; start: DateTime; role: "SUPER_ADMIN" | "ADMIN" | "EMPLOYEE" };

function people(today: DateTime, r: () => number): Person[] {
  const out: Person[] = [];
  for (const d of DEPTS) {
    d.people.forEach((name, i) => {
      const owner = d.name === "Operations" && i === 0;
      const head = i === 0;
      const email = `${name.toLowerCase().replace(/[^a-z ]/g, "").replace(/ /g, ".")}@brightwave.example`;
      out.push({
        name,
        email,
        dept: d.name,
        title: owner ? "Managing Director" : d.titles[Math.min(i, d.titles.length - 1)],
        start: today.minus({ days: 40 + Math.floor(r() * 1400) }),
        role: owner ? "SUPER_ADMIN" : d.name === "People" && (head || name === "Sajid Reza") ? "ADMIN" : "EMPLOYEE",
      });
    });
  }
  return out;
}

const isWeekend = (d: DateTime) => d.weekday === 5 || d.weekday === 6; // Friday and Saturday
const dateOnly = (d: DateTime) => new Date(Date.UTC(d.year, d.month - 1, d.day));
const workingDays = (a: DateTime, b: DateTime) => {
  let n = 0;
  for (let d = a; d <= b; d = d.plus({ days: 1 })) if (!isWeekend(d)) n++;
  return n;
};

/** Newest attendance date in the database as an ISO date, or null when there is none. */
export async function latestAttendanceDate(client: PrismaClient): Promise<string | null> {
  const row = await client.attendance.aggregate({ _max: { workDate: true } });
  return row._max.workDate ? row._max.workDate.toISOString().slice(0, 10) : null;
}

export function todayInDhaka(): string {
  return DateTime.now().setZone(ZONE).toISODate()!;
}

/** Public holidays in the demo company. The browser tests avoid them when they book leave. */
export const DEMO_HOLIDAYS = [
  { d: "2026-12-16", name: "Victory Day" },
  { d: "2026-12-25", name: "Christmas Day" },
  { d: "2027-02-21", name: "International Mother Language Day" },
] as const;

export async function seedDemo(client: PrismaClient): Promise<void> {
  const now = DateTime.now().setZone(ZONE);
  const today = now.startOf("day");
  const r = rng(20261208);

  await client.$executeRawUnsafe(
    'TRUNCATE "Event","OrgPolicy","User","Organisation","Department","Holiday","LeaveType","Job","Candidate","AiCallLog","ApiKey","WebhookEndpoint","LoginToken","AgentDefinition" RESTART IDENTITY CASCADE',
  );

  const org = await client.organisation.create({
    data: {
      name: "Brightwave Studio",
      legalName: "Brightwave Studio Ltd.",
      industry: "Agency",
      sizeBand: "11-50",
      address: "House 14, Road 11, Banani, Dhaka",
      phone: "+880 1700 000 000",
      website: "https://brightwave.example",
      siteHeadline: "Build products people love, with Brightwave",
      siteAbout: "Brightwave Studio is a 40-person design and engineering studio in Dhaka. We build web and mobile products for brands across South Asia. We keep teams small, give people real ownership and like to ship.",
      siteContact: "careers@brightwave.example",
    },
  });
  await client.orgPolicy.create({ data: { orgId: org.id, workStart: "09:30", graceMinutes: 15, standardHours: 8, weekendDays: [5, 6] } });

  for (const h of DEMO_HOLIDAYS) {
    await client.holiday.create({ data: { date: new Date(h.d + "T00:00:00Z"), name: h.name } });
  }

  const depts: Record<string, string> = {};
  for (const d of DEPTS) depts[d.name] = (await client.department.create({ data: { name: d.name } })).id;

  const [annual, sick, casual] = await Promise.all([
    client.leaveType.create({ data: { name: "Annual leave", annualDays: 20, paid: true } }),
    client.leaveType.create({ data: { name: "Sick leave", annualDays: 10, paid: true } }),
    client.leaveType.create({ data: { name: "Casual leave", annualDays: 10, paid: true } }),
  ]);

  // People, users and employees.
  const list = people(today, r);
  const emp: { id: string; userId: string; p: Person }[] = [];
  const headByDept: Record<string, string> = {};
  for (const p of list) {
    const user = await client.user.create({ data: { email: p.email, name: p.name, role: p.role, locale: "en", timeZone: ZONE } });
    const e = await client.employee.create({
      data: {
        userId: user.id,
        departmentId: depts[p.dept],
        managerId: p.role === "SUPER_ADMIN" ? null : headByDept[p.dept] ?? null,
        title: p.title,
        startDate: dateOnly(p.start),
      },
    });
    if (!headByDept[p.dept]) headByDept[p.dept] = e.id;
    emp.push({ id: e.id, userId: user.id, p });
  }
  const ownerRec = emp.find((e) => e.p.role === "SUPER_ADMIN")!;

  // Leave: two people are away today, three requests wait for a decision.
  const away = [emp[2], emp[17]];
  const leaves: { e: (typeof emp)[number]; type: string; a: DateTime; b: DateTime; state: "PENDING" | "APPROVED" | "REJECTED"; reason: string }[] = [
    { e: away[0], type: sick.id, a: today.minus({ days: 1 }), b: today.plus({ days: 1 }), state: "APPROVED", reason: "Fever" },
    { e: away[1], type: annual.id, a: today.minus({ days: 0 }), b: today.plus({ days: 4 }), state: "APPROVED", reason: "Family trip" },
    { e: emp[9], type: annual.id, a: today.minus({ days: 11 }), b: today.minus({ days: 7 }), state: "APPROVED", reason: "Wedding" },
    { e: emp[5], type: annual.id, a: today.plus({ days: 10 }), b: today.plus({ days: 14 }), state: "PENDING", reason: "Visiting family in Sylhet" },
    { e: emp[21], type: casual.id, a: today.plus({ days: 3 }), b: today.plus({ days: 3 }), state: "PENDING", reason: "Bank and passport appointments" },
    { e: emp[12], type: sick.id, a: today.plus({ days: 1 }), b: today.plus({ days: 2 }), state: "PENDING", reason: "Dental procedure" },
    { e: emp[27], type: annual.id, a: today.plus({ days: 20 }), b: today.plus({ days: 22 }), state: "REJECTED", reason: "Short break" },
  ];
  const awaySet = new Map<string, DateTime[]>();
  for (const l of leaves) {
    await client.leaveRequest.create({
      data: {
        employeeId: l.e.id,
        typeId: l.type,
        startDate: dateOnly(l.a),
        endDate: dateOnly(l.b),
        days: Math.max(1, workingDays(l.a, l.b)),
        reason: l.reason,
        state: l.state,
        decidedById: l.state === "PENDING" ? null : ownerRec.userId,
        decidedAt: l.state === "PENDING" ? null : now.minus({ days: 2 }).toJSDate(),
        decisionNote: l.state === "REJECTED" ? "Busy period; please move to January" : null,
        createdAt: now.minus({ days: l.state === "PENDING" ? 1 : 6 }).toJSDate(),
      },
    });
    if (l.state === "APPROVED") {
      const days = awaySet.get(l.e.id) ?? [];
      for (let d = l.a; d <= l.b; d = d.plus({ days: 1 })) days.push(d);
      awaySet.set(l.e.id, days);
    }
  }

  // Attendance for the last 14 days. Today only has check-ins that already "happened".
  const rows: { employeeId: string; workDate: Date; checkInAt: Date; checkOutAt: Date | null; late: boolean }[] = [];
  for (let back = 13; back >= 0; back--) {
    const day = today.minus({ days: back });
    if (isWeekend(day)) continue;
    const isToday = back === 0;
    for (const e of emp) {
      if (e.p.start > day) continue;
      if ((awaySet.get(e.id) ?? []).some((d) => d.hasSame(day, "day"))) continue;
      if (r() > 0.93) continue; // absent without leave
      const late = r() < 0.13;
      const minutes = late ? 9 * 60 + 46 + Math.floor(r() * 50) : 8 * 60 + 48 + Math.floor(r() * 56);
      const inAt = day.plus({ minutes });
      if (isToday && inAt > now.minus({ minutes: 3 })) continue;
      const outAt = isToday ? null : day.plus({ minutes: 17 * 60 + 25 + Math.floor(r() * 70) });
      rows.push({ employeeId: e.id, workDate: dateOnly(day), checkInAt: inAt.toJSDate(), checkOutAt: outAt?.toJSDate() ?? null, late: minutes > 9 * 60 + 45 });
    }
  }
  await client.attendance.createMany({ data: rows });

  // One person is on notice, with a handover in progress (the plan's exit scenario).
  const leaver = emp[7];
  await client.employee.update({ where: { id: leaver.id }, data: { status: "ON_NOTICE" } });
  const exitCase = await client.exitCase.create({
    data: { employeeId: leaver.id, lastWorkingDay: dateOnly(today.plus({ days: 4 })), reasonCode: "resignation" },
  });
  const successor = emp[3];
  const tasks: { kind: "HANDOVER" | "ACCESS" | "ASSET" | "KNOWLEDGE"; title: string; done: boolean; accepted: boolean }[] = [
    { kind: "HANDOVER", title: "Hand over the client portal project", done: false, accepted: false },
    { kind: "KNOWLEDGE", title: "Document the deployment steps", done: false, accepted: true },
    { kind: "ACCESS", title: "Remove repository and cloud access", done: false, accepted: true },
    { kind: "ASSET", title: "Return laptop and badge", done: true, accepted: true },
  ];
  for (const t of tasks) {
    await client.exitTask.create({
      data: {
        caseId: exitCase.id,
        kind: t.kind,
        title: t.title,
        ownerId: leaver.id,
        successorId: successor.id,
        successorAcceptedAt: t.accepted ? now.minus({ days: 1 }).toJSDate() : null,
        state: t.done ? "DONE" : "OPEN",
        dueOn: dateOnly(today.plus({ days: 10 })),
      },
    });
  }

  // Hiring.
  const jobs = await Promise.all(
    [
      { title: "Senior Frontend Engineer", department: "Engineering", workMode: "hybrid",
        description: "Brightwave builds web products for brands across South Asia. As a Senior Frontend Engineer you will own the interface of our client projects, from the first prototype to the production release.\n\nWhat you will do\n- Build fast, accessible interfaces in React and TypeScript.\n- Work with designers to turn ideas into polished, reusable components.\n- Review code, mentor two or three engineers and keep quality high.\n\nWhat we offer\n- A hybrid week: three days in our Banani office, two from home.\n- A small team, real ownership and a learning budget.",
        criteria: [{ id: "c1", label: "5+ years building production interfaces with React and TypeScript", must: true }, { id: "c2", label: "Shipped accessible, responsive web applications", must: true }, { id: "c3", label: "Mentors or reviews the work of other engineers", must: false }] },
      { title: "Product Designer", department: "Design", workMode: "onsite",
        description: "Join our design studio and shape the look and feel of the products we build with clients.\n\nWhat you will do\n- Run discovery with clients and turn it into flows, wireframes and high-fidelity designs.\n- Maintain our design system together with the engineers.\n- Test designs with real users and improve them.\n\nWhat we offer\n- A friendly studio in Banani, Dhaka.\n- Projects across fintech, health and education.",
        criteria: [{ id: "c1", label: "A portfolio of shipped product design work", must: true }, { id: "c2", label: "Experience with a design system in Figma", must: true }, { id: "c3", label: "Has run user research or usability tests", must: false }] },
      { title: "Sales Executive", department: "Sales", workMode: "onsite",
        description: "Help growing companies discover how Brightwave can build their next product.\n\nWhat you will do\n- Find and qualify new clients, then take them from first call to signed proposal.\n- Work with our designers and engineers to scope projects honestly.\n- Keep our pipeline accurate and share what you learn from the market.\n\nWhat we offer\n- Base pay plus commission, with a clear path to account lead.",
        criteria: [{ id: "c1", label: "2+ years of business-to-business sales experience", must: true }, { id: "c2", label: "Has closed deals with a written proposal", must: true }, { id: "c3", label: "Confident in English and Bangla, written and spoken", must: false }] },
    ].map((j) => client.job.create({ data: { ...j, criteria: j.criteria, status: "OPEN" } })),
  );
  const cands: [string, number, "APPLIED" | "SCREEN" | "INTERVIEW" | "OFFER"][] = [
    ["Mahin Alam", 0, "INTERVIEW"], ["Priyanka Das", 0, "SCREEN"], ["Rakib Hossain", 0, "APPLIED"], ["Sabrina Kabir", 0, "APPLIED"],
    ["Tuhin Mondal", 1, "OFFER"], ["Nadia Sultana", 1, "SCREEN"], ["Asif Iqbal", 1, "APPLIED"],
    ["Munia Akter", 2, "APPLIED"], ["Hasib Rahman", 2, "SCREEN"],
  ];
  const seeded: { appId: string; name: string; criteria: { id: string; label: string; must: boolean }[] }[] = [];
  for (const [name, j, stage] of cands) {
    const c = await client.candidate.create({ data: { name, email: `${name.toLowerCase().replace(/ /g, ".")}@mail.example` } });
    const app = await client.application.create({
      data: { jobId: jobs[j].id, candidateId: c.id, stage, source: j === 0 ? "Referral" : "Careers page", stageChangedAt: now.minus({ days: 1 + Math.floor(r() * 6) }).toJSDate() },
    });
    seeded.push({ appId: app.id, name, criteria: jobs[j].criteria as { id: string; label: string; must: boolean }[] });
  }
  await seedHiringEvidence(client, seeded, emp.find((e) => e.p.role !== "EMPLOYEE")?.userId ?? emp[0]!.userId);

  await seedWork(client, new Map(emp.map((e) => [e.p.name, e.userId])), today);
  await seedPay(client, emp.map((e) => ({ id: e.id, userId: e.userId, name: e.p.name, title: e.p.title, role: e.p.role, start: e.p.start })), today);
  await seedNotifications(client, emp.map((e) => ({ userId: e.userId, role: e.p.role })));

  // Recent activity.
  const act: [string, string, string, number, Record<string, unknown>?][] = [
    ["leave.requested", emp[12].userId, "LeaveRequest", 45, { days: 2 }],
    ["application.created", ownerRec.userId, "Application", 120],
    ["exit.opened", emp[34].userId, "ExitCase", 300, { employee: leaver.p.name }],
    ["leave.decided", ownerRec.userId, "LeaveRequest", 640, { state: "APPROVED" }],
    ["application.stage_changed", emp[33].userId, "Application", 900, { to: "INTERVIEW" }],
    ["leave.requested", emp[5].userId, "LeaveRequest", 1300, { days: 5 }],
  ];
  for (const [verb, actorId, subjectType, mins, meta] of act) {
    await client.event.create({ data: { verb, actorId, subjectType, subjectId: "demo", meta: (meta ?? {}) as never, at: now.minus({ minutes: mins }).toJSDate() } });
  }
}
