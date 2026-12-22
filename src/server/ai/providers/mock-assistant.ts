// Offline assistant for the demo, tests and setups with no AI service. It reads the question for keywords, asks for
// the matching lookups, and answers with what they returned. It understands far less than a real model, but it shows
// real data and follows the same rules: only the tools it is given, read-only.
import type { AssistantIn, AssistantOut } from "../schemas";

const STOP = new Set(["Who", "What", "When", "Where", "How", "Show", "Tell", "Is", "Are", "Do", "Does", "Can", "Could", "Give", "List", "Find", "Search", "My", "The", "Please", "Hi", "Hello", "Orqi", "And", "Any", "Which", "Today", "Yesterday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday", "I", "It", "Of", "In", "On", "To", "For", "Was", "Were", "Did", "Have", "Has", "Had", "Will", "Would", "Should", "Am", "Why", "Get", "Check", "Need", "Want", "Thanks", "Thank", "Yes", "No", "Ok", "Okay", "Let", "Look", "Open", "Great", "Good", "Next", "Last", "This", "That", "These", "Those", "There", "Here", "We", "You", "He", "She", "They", "A", "An", "At", "By", "If", "So", "As", "Or", "But"]);

/** A person's name from the question: the first run of capitalised words that is not a question word. */
export function nameIn(question: string): string {
  const words = question.replace(/['’]s\b/g, "").replace(/[?!.,;:]/g, " ").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (const w of words) {
    if (/^[A-Z][a-z'’-]+$/.test(w) && !STOP.has(w)) out.push(w);
    else if (out.length) break;
  }
  return out.join(" ");
}

const HELP = (role: AssistantIn["user"]["role"]) =>
  role === "EMPLOYEE"
    ? "I can look up your own attendance, your leave balance and requests, your tasks, your profile, and company information such as working hours, holidays and announcements. Try: \"How many leave days do I have left?\""
    : "I can look up your own data and, for the whole company: today's overview, attendance, leave requests, tasks, people, hiring and exit cases. Try: \"Who is late today?\" or \"Show pending leave requests.\"";

export function mockAssistant(input: AssistantIn): AssistantOut {
  const q = input.question;
  const has = new Set(input.tools.map((t) => t.name));
  const done = new Set(input.results.map((r) => r.tool));
  const admin = input.user.role !== "EMPLOYEE";
  const mine = /\b(my|me|i|i'm|am i|do i|have i)\b/i.test(q);
  const name = nameIn(q);

  if (/^\s*(please\s+)?(approve|reject|decline|delete|remove|change|update|edit|send|assign|cancel|fire|hire|promote|create)\b/i.test(q) && !input.results.length) {
    return { action: "answer", answer: "I can only look things up. I cannot change, approve or send anything. Use the page for it in the menu, and ask me when you want to check the facts first." };
  }

  if (!admin && !input.results.length && (name || (/\bwho\b/i.test(q) && !/\bwho am i\b|\bwho is my\b/i.test(q)) || /\b(everyone|everybody|all (the )?(employees|staff|people)|whole company|company-wide|other people|others|colleagues?|someone else|his|her|their)\b/i.test(q)) && !/\bmy\b/i.test(q)) {
    return { action: "answer", answer: "I can only look at your own information, and general company information such as working hours, holidays and announcements. For other people, ask HR." };
  }

  const wanted: { tool: string; args?: Record<string, unknown> }[] = [];
  const add = (tool: string, args?: Record<string, unknown>) => { if (has.has(tool) && !wanted.some((w) => w.tool === tool)) wanted.push({ tool, args }); };
  const t = q.toLowerCase();

  if (/\bwho am i\b|\bmy (profile|title|role|manager|department|designation|job)\b|\bwho is my (manager|boss)\b/.test(t)) add("my_profile");
  if (admin && name && /attendance|late|absent|leave|how is|how has|about|details|report|performance|record/.test(t) && !mine) add("employee_report", { q: name });
  if (admin && !mine && /\b(late|absent|present|came in|checked in|attendance|no.?show)\b/.test(t) && !name) add("team_attendance", /yesterday/.test(t) ? { date: new Date(Date.now() - 86_400_000 + 6 * 3_600_000).toISOString().slice(0, 10) } : {});
  if (admin && !mine && /pending|waiting|leave request|on leave|who.*(away|off)|time off|approv/.test(t)) add("leave_requests");
  if (admin && /overview|summary|brief|headcount|how many (people|employees|staff)|company|dashboard|status|what.?s happening|today/.test(t) && !wanted.length) add("company_overview");
  if (admin && !mine && /\b(overdue|workload|all tasks|task monitor|tasks? (overview|status))\b/.test(t)) add("tasks_overview");
  if (admin && /\b(job|jobs|hir(e|ing)|candidate|candidates|pipeline|applicant|applicants|interview|interviews|recruit\w*|vacanc\w*|roles?)\b/.test(t)) add("hiring_overview");
  if (admin && /\b(exit|exits|leaving|resign\w*|handover|notice|offboard\w*)\b/.test(t)) add("exit_cases");
  if (admin && !wanted.some((w) => w.tool === "employee_report") && /\b(who is|find|search|look ?up|people in|employees?|team|staff|department|reports? to)\b/.test(t) && (name || /\bin\b/.test(t))) {
    add("find_employee", { q: name || (t.split(/\bin\b/)[1] ?? "").replace(/[?.!]/g, "").replace(/\b(the|team|department)\b/g, "").trim() });
  }
  if (!admin || mine) {
    if (/attendance|check.?in|checked in|clock|late|hours|present/.test(t)) add("my_attendance");
    if (/leave|vacation|days off|time off|sick|casual|balance/.test(t)) add("my_leave");
    if (/task|todo|to-do|deadline|overdue|assigned/.test(t)) add("my_tasks");
  } else {
    if (/\bmy (attendance|leave|tasks?)\b/.test(t)) { add(/attendance/.test(t) ? "my_attendance" : /leave/.test(t) ? "my_leave" : "my_tasks"); }
  }
  if (/holiday|announce|working hours|work start|start time|weekend|grace|policy|office hours|news/.test(t) && !(admin && !mine && /leave/.test(t))) add("company_info");

  const next = wanted.find((w) => !done.has(w.tool));
  if (next && input.results.length < 3) return { action: "tool", tool: next.tool, args: next.args ?? {} };
  if (input.results.length) return { action: "answer", answer: input.results.map((r) => r.summary).join("\n\n") };
  return { action: "answer", answer: HELP(input.user.role) };
}
