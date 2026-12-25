# Requirement coverage matrix — finalized

Date: 15 December 2026. Source of truth: PRD.md §5. This matrix covers all 161 functional IDs. “Implemented and verified” requires cited automated or recorded acceptance evidence; code presence alone is not verification. Original wording is reproduced from the PRD.

## Follow-up evidence — 24 December 2026

The table and its totals below are the historical 15 December snapshot, not a newly recounted status. The following later evidence supersedes conflicting historical notes but does not by itself establish every clause of each requirement:

| Requirement | Later evidence and remaining boundary |
|---|---|
| FR-M1-07, FR-M2-05, FR-M5-06 | `e2e/day1-p0.spec.ts` passed twice: policy edit/save and Employee denial, employee search/department filter, and own-case access versus an unrelated case. Other acceptance details remain subject to the original row. |
| FR-M7-17, FR-M7-23–24 | `e2e/agent-studio.spec.ts` passed twice: agent status, last run, accepted/dismissed counts and proposal decisions including dismissal reason. The current agent list uses cards rather than columns. |
| FR-M11-01–02 | Strict mock compiler evaluation on synthetic fixtures: valid 28/30 (93.33%), semantic 24/30 (80%), safe rejection 15/15, dry-run equivalence 25/25. `eval:compile:check` and a dedicated GitHub workflow exist; the hosted workflow has not been run. Historical local-model compiler results and mock results do not establish production evidence/bias quality. |
| FR-M12-01, FR-M12-03–05 | A dedicated compiler workflow exists but does not run all PRD CI stages; hosted CI remains unverified. The current Compose stack built, migrated and served health checks on a disposable development-machine stack, and a synthetic backup restored into a separate database. Independent clean-machine deployment is still outstanding. |
| FR-M14-04, FR-M15-04, FR-M21-01–02 | Focused browser checks passed twice for interviewer-load labels, accepted-offer form prefill, and candidate CSV preview, error download and apply. Other roles and cases are not thereby exhaustively verified. |
| FR-M18-03–05 | Browser checks twice displayed a synthetic failed webhook delivery and refused Employee access. This did not run the delivery worker or test public HTTPS delivery. |
| FR-M20-01–04 | Catalogue key/placeholder checks passed and Chromium rendered the candidate-portal Bangla heading with Noto Sans Bengali. Focused keyboard and axe checks passed on six routes at two viewport widths; native-speaker, screen-reader and complete WCAG reviews remain outstanding. |

See `docs/2-day-finish-plan.md`, `docs/aud013-accessibility-audit.md`, and `docs/showcase-readiness-2026-12-15.md` for dated results and limitations.

## M1 — Foundations

Implementation boundary: setup, auth/session, env, org server. Baseline evidence: setup/auth/unit/e2e evidence; current build/typecheck pass.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M1-01 | First-run page `/setup` is available only while Organisation has zero rows; it creates the organisation, the policy row with defaults, and the Owner account; afterwards the route returns 404 | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M1-02 | The setup page offers to create a second Admin | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M1-03 | Credentials sign-in through Auth.js with bcryptjs at cost 12, signed JWT sessions of 12 hours, with user id, role and locale in the token | Implemented with accepted deviation | Reconciled 15 Dec 2026. AUD-014: user accepted the custom signed-cookie session architecture in place of Auth.js/JWT; server-side revocation and replay tests passed. See `docs/implementation-progress.md`. | — | — |
| FR-M1-04 | Company account onboarding: HR confirms a hire and requests provisioning; a Super Admin provisions the company identity and issues the Employee invite. A Super Admin also provisions HR Admin accounts directly. For app-managed passwords, `/set-password?token=...` consumes an INVITE LoginToken (random 32 bytes, only SHA-256 stored, 72-hour expiry). Reset uses kind RESET. See [company account provisioning](docs/access-architecture.md#company-account-provisioning) for SSO and mailbox setup. | Implemented but unverified | Provisioning needs a real-role browser journey. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P1 |
| FR-M1-05 | Throttle: five failed sign-ins per email and per IP in 15 minutes produce a short lock. In-memory counter is acceptable for one deployment and is noted in the deploy doc | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M1-06 | Users are deactivated, never deleted; `active = false` blocks sign-in and records stay for the audit log | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M1-07 | Organisation settings and work policy: timezone, workStart, graceMinutes, standardHours, weekendDays, aiDailyCallCap. Defaults: Asia/Dhaka, 09:30, 15, 8, Friday and Saturday (days 5 and 6), 200 | Implemented but unverified | Settings permissions/defaults need a page-level pass. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M1-08 | The app refuses to start when a required environment value is missing (single `env.ts` validated with Zod) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M1-09 | `GET /api/health` reports database and AI provider status (also FR-M12-02) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M1-10 | Seed data per Appendix D: `npm run seed` and `npm run seed:demo`, both idempotent | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
| FR-M1-11 | Audit log page for Owner and Admin showing the Event stream | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M2 — Employees

Implementation boundary: hr employees, org-tree, employee pages. Baseline evidence: hierarchy/account-directory/database evidence; page breadth not fully rerun.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M2-01 | `createEmployee` (Admin) creates User and Employee, sends the invite and emits `user.invited` | Implemented but unverified | Invite delivery is configuration-dependent; event/mailbox path needs confirmation. | AUD-016 | P2 |
| FR-M2-02 | `updateEmployee` refuses a manager assignment that creates a loop, by walking up the chain | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M2-03 | `deactivateEmployee` sets `active = false`; status EXITED is set only through the exit workflow | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M2-04 | `listEmployees` (Admin; Manager for own reports) is paged and selects columns explicitly so sensitive fields are excluded | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M2-05 | Pages `/employees` (search, filter by department) and `/employees/[id]` (profile, manager, attendance summary, leave balances, exit case when present) | Implemented but unverified | Permitted-role rendering was not comprehensively rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M2-06 | Demo seed has 40 employees in 5 departments | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M3 — Attendance

Implementation boundary: hr attendance, hr-policy, attendance pages. Baseline evidence: unit/integration/e2e evidence; load target preliminary.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M3-01 | `checkIn()` uses the signed-in employee and today's local date, and rejects on a weekend or holiday with a clear message | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M3-02 | One row per (employeeId, workDate); a second check-in the same day returns the existing row | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M3-03 | `checkOut()` requires an open row, sets checkOutAt, refuses if earlier than check-in | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M3-04 | The late flag is stored at check-in from `isLate` (a Boolean `late`, default false, on Attendance) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M3-05 | Day view for Admin and Manager shows on_time, late, absent, on_leave, weekend. Absent means a working day, no row, no approved leave, and local time past the late limit | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M3-06 | Month view per employee: days, hours worked, late count | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M3-07 | Check-in is one indexed upsert with no model call | Needs improvement | Load evidence is preliminary and misses the full stated scenario. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M3-08 | Policy maths is pure code in `hr-policy.ts` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M4 — Leave

Implementation boundary: hr leave, leave-rules, leave pages. Baseline evidence: unit/integration/browser privacy evidence.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M4-01 | Leave types seeded as editable defaults: Annual 14, Casual 10, Sick 14, Unpaid (0 limit); Admin can configure. They are not legal statements; the employer confirms them against the Labour Act and contracts | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M4-02 | `requestLeave` computes days with `leaveDays`; refuses if balance would go negative for limited types, if the range is in the past beyond a 7-day backdating limit, or if it overlaps another non-rejected request | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M4-03 | A request emits `leave.requested` and notifies the manager through Event plus an unread flag on the manager's page | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M4-04 | `decideLeave(id, decision, note?)` by the employee's manager or Admin; not the requester; only from PENDING; emits `leave.decided` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M4-05 | `leaveBalance` is allowance minus approved days in the calendar year, computed on read and never stored | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M4-06 | Pages `/leave` (my requests, balance cards, request form) and `/leave/team` (pending first, calendar of who is away) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M4-07 | An employee cannot see another employee's leave reason | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M5 — Exit

Implementation boundary: hr exit, exit-rules, exit pages. Baseline evidence: unit/core evidence; database/page journey not rerun.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M5-01 | `openExitCase` (Admin): sets the employee ON_NOTICE, creates template tasks, emits `exit.opened`. Templates: one HANDOVER per active responsibility entered by the manager, plus ACCESS, ASSET, KNOWLEDGE | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M5-02 | `assignSuccessor` (Manager or Admin): the successor gets an in-app task | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M5-03 | `acceptHandover` by the successor sets `successorAcceptedAt`; the successor cannot be the departing person | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M5-04 | `completeTask` by the task owner or Admin; the case page shows a progress bar and a warning for any handover with no accepted successor within 5 working days of the last day | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M5-05 | `closeExitCase` (Admin) is allowed when no HANDOVER is open, or when the Admin enters a reason; sets EXITED, endDate, `active = false`; emits `exit.closed` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M5-06 | Pages `/exit` (cases, filter by state), `/exit/[id]`, and an employee view of their own case | Implemented but unverified | Exit pages were not rendered in this continuation. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M5-07 | Exit data is deleted or anonymised 12 months after the case closes unless the employer sets another period | Implemented and verified | Reconciled 15 Dec 2026. AUD-006: closure timestamp, exact cutoff, late closure, legacy anchor policy and repeat runs tested on PostgreSQL. See `docs/implementation-progress.md`. | — | — |
## M7 — Agent compiler and Studio

Implementation boundary: agent-spec, server/agents, Agent Studio. Baseline evidence: agent unit/integration evidence; two Agent Studio browser tests passed.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M7-01 | The spec is closed: no free-form code, no SQL, no URLs, no outside addresses. One Zod schema validates the model output, the stored version, and the executor input | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-02 | Sources are exactly attendance, leave_request, exit_task, application | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-03 | Exactly 12 operators: eq, neq, lt, lte, gt, gte, in, is_null, not_null, older_than_days, due_within_working_days, is_today | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-04 | At most 6 conditions, joined with AND | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-05 | Triggers: manual, or schedule with frequency daily, weekdays or weekly, a time `HH:MM`, and a weekday (0 to 6) for weekly | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-06 | Output has kind finding, task_proposal or reminder; title 3 to 120 characters; body 3 to 500 characters; severity info or attention; recipient is a role (ADMIN, MANAGER, OWNER) or a catalog recipient field | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-07 | Limits: `maxPerRun` and `maxRemindersPerDay`, each 1 to 100 | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-08 | The catalog is the only door from a spec to the database. For each source it lists table, readable fields, allowed operators per field, display tokens and recipient fields. Database column paths are never sent to the model | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-09 | Sensitive fields are absent from the catalog: leave reason and decision note, offer amount, scorecard ratings and notes, candidate name, email and phone, evaluation text, any password or token field | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-10 | Role recipients: MANAGER means the manager of the employee the row belongs to; with none, or when the source has no employee, the proposal goes to every Admin. ADMIN and OWNER mean all users with that role | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-11 | The application source has no employee path and no candidate personal fields | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-12 | `compileAgent(request)` calls `compile-agent` at most 3 times (first attempt plus two repair rounds), feeding validator messages back as `errors` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-13 | `validateAgainstCatalog` checks: every field exists for the source; every op is allowed for the field; enum values are valid; value type is right and absent for is_null, not_null, is_today; every `{{token}}` in title and body is a display token of that source; a `userField` recipient is in `recipientFields`; a weekly schedule has a weekday; department scope ids exist | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-14 | The request input is 10 to 600 characters | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-15 | The compiler returns `spec`, up to 6 assumptions and up to 6 unsupported parts; `spec` is null when nothing can be built | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-16 | A request that cannot be repaired is shown as plain errors; nothing is saved | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-17 | `/agents` lists name, status, last run, proposals accepted versus dismissed, and pause or resume | Implemented but unverified | Agent list/review/inbox browser coverage is incomplete. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-18 | `/agents/studio` has a text box, three example requests and a Compile button; plain-word errors when the compiler cannot build | Implemented but unverified | Agent Studio browser coverage is limited. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-19 | After compile, the page shows a plain-words description built by `renderSpec(spec)`, never by the model, with assumptions and unsupported parts listed above it. Example output from the Plan: "Looks at: exit tasks. Picks those where: kind is HANDOVER, state is OPEN, no successor accepted, last working day within 5 working days. Runs: every weekday at 09:00. Creates: a task proposal for the person's manager. At most 20 per run." | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-20 | Dry run shows counts and a table of up to 10 matching records with rendered message and recipient; nothing is written | Implemented but unverified | Dry-run persistence/UI table need a real DB journey. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-21 | Submit for review saves a draft version; the reviewer sees the same plain-words spec, the dry-run sample and a diff from the previous version | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-22 | `/agents/review/[versionId]`: Publish is disabled for the author; reject with a note | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-23 | `/inbox` shows proposals addressed to the signed-in person; accept (opens the record) or dismiss with a reason from: not relevant, already handled, wrong person, too frequent, other, plus free text | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-24 | A person sees every proposal that concerns them, with the rule that produced it | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M7-25 | The executor builds a Prisma filter from the catalog only; operator mapping as in Plan p.42 | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-26 | Dry run writes an AgentRun with `dryRun = true` and no proposals | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-27 | Real run needs a PUBLISHED agent with `publishedAt` set; otherwise it throws "not published" | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-28 | Idempotency: `dedupeKey = versionId:subjectId:localDate`, unique `(agentId, dedupeKey)`, created with skipDuplicates. A dismissed proposal is not recreated the same day | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-29 | Caps: at most `maxPerRun` proposals per run with overflow recorded; at most `maxRemindersPerDay` per day | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-30 | The executor writes only AgentRun and AgentProposal | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-31 | A failed run writes an AgentRun with status FAILED, an error text and the attempts count (two attempts); the page shows it | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-32 | Scheduler `runDueAgents()` from the cron route: due when local time is past `at`, the day matches (weekdays skips the policy's weekend days), and no successful non-dry run of that version exists since local midnight; handles at most 20 agents and stops after 50 seconds, resuming next tick | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-33 | `renderProposal` replaces only declared display tokens; any other `{{...}}` is left out; the proposal stores subject type and id and the page joins the live record, so no personal data is copied beyond the display tokens | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-34 | `publishVersion` (Admin or Owner): the author cannot approve; a successful dry run in the last 24 hours is required; sets `reviewerId` and `publishedAt`; sets the agent PUBLISHED; emits `agent.published` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-35 | A published AgentVersion is never edited; a change is a new row with the next number; unique `(agentId, number)` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-36 | Pause sets the agent to PAUSED and stops scheduled runs; existing proposals remain | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M7-37 | Each version stores the original request, assumptions and the prompt version | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M8 — Built-in agents

Implementation boundary: briefing, scheduler, seed. Baseline evidence: unit/scheduler evidence; real cron/mail not exercised.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M8-01 | Built-in agents are seeded at install as published versions with `builtin = true` and reviewer "system"; an Admin can pause but not edit them; copying starts a normal draft | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
| FR-M8-02 | Late-arrival note: attendance where late is true and workDate is today; every weekday at 11:00; a finding with severity info; up to 50 per run; recipient is the employee's manager | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
| FR-M8-03 | Pending leave chaser: leave requests in PENDING created more than 2 days ago; every weekday at 10:00; a finding with severity attention; recipient is the employee's manager | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
| FR-M8-04 | Weekly briefing is a code job `sendWeeklyBriefing()`, not a spec. It emails each Owner an attendance rate, late count, pending leave, open exit tasks, and applications stuck beyond the stage rule, at 08:00 on Sunday in the Owner's own time zone (`User.timeZone`, else the organisation's) | Implemented but unverified | Email delivery and timezone behavior need an external-service test. | AUD-016 | P2 |
| FR-M8-05 | The cron route calls the briefing check hourly and sends only when the Owner's local time is past 08:00 on Sunday and no `briefing.sent` event exists for that Owner this week | Implemented but unverified | Cron invocation was not exercised against a deployment. | AUD-016 | P2 |
| FR-M8-06 | The demo seed publishes two built-in agents; no custom agents exist so the demo creates the handover checker live | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
## M9 — Hiring lite

Implementation boundary: hiring jobs/intake/extract/consent and pages. Baseline evidence: acceptance, hiring tests and browser evidence.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M9-01 | `createJob` (Recruiter or Admin): title, department, work mode (onsite, hybrid, remote), description, status DRAFT; publishing sets OPEN | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-02 | Criteria are 4 to 8 items `{id, label, must}`. The recruiter writes them or asks `draft-criteria` for a starting list and edits. The model list is a draft and is never auto-saved | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-03 | Criteria describe work, not people. The editor warns when a label contains protected terms (age, gender, religion, marital, nationality, photo) and the server refuses to save them | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-04 | In Tier 1 an admin creates an application through a form; fields: name, email, phone (optional), resume (PDF or DOCX, up to 5 MB), optional cover note, required consent checkbox | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-05 | Server checks: Zod validation, MIME and extension allow-list, size limit, hidden honeypot, per-IP limit of 5 applications per hour; plain rejection messages, never a stack trace | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-06 | One transaction: upsert Candidate by email; create Application (unique per job and candidate); create ConsentRecord; store file; create Document; emit `application.created` and `consent.granted` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-07 | Application without the consent checkbox is rejected | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-08 | After the transaction, extract text (unpdf for PDF, mammoth for DOCX) and create chunks (800 characters, 100 overlap). A failure sets `text = null` and shows "text could not be read, add it by hand" without failing the application | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-09 | Scanned PDFs return little text: show a notice and let the recruiter paste text. OCR is out of scope | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-10 | Stage list uses six fixed stages: APPLIED, SCREEN, INTERVIEW, OFFER, HIRED, REJECTED | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M9-11 | Consent notice in English and Bangla states what is collected, why, how long it is kept (default 12 months, configurable) and how to ask for a copy or deletion; the notice text is stored in versioned files `consent.en.md` and `consent.bn.md` and the stored version points to the exact words shown | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M10 — Evidence review

Implementation boundary: evidence core, evaluation route, evidence UI. Baseline evidence: contract/unit/browser evidence; real-model quality open.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M10-01 | `evaluateApplication` guard: Recruiter, Admin or Owner; the application must have a non-withdrawn consent | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-02 | The core loads job criteria and the application's document text, redacts per section 6.4, builds `EvaluateIn` with source ids (source text up to 24,000 characters per source; 1 to 8 criteria) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-03 | The model returns, per criterion, `supported` (boolean), `quote` (max 400 characters, nullable) and `sourceId` (nullable), plus summary (max 1,200 characters), up to 5 strengths, up to 5 concerns, up to 6 questions (each max 300 characters) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-04 | The core derives status itself: supported and quote found in the named source gives SELF_REPORTED; supported but quote not found gives NEEDS_VERIFICATION; not supported gives MISSING. The model never sets a status | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-05 | Quote matching normalises case, spacing, quotes and punctuation (NFKC, lower case, non-letter/mark/number runs to a space), keeps Bangla vowel signs, and requires a quote of at least 12 normalised characters | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-06 | `AiEvaluation` stores model, promptVersion, summary, strengths, concerns, questions, and criteria items with status, quote, sourceType, sourceId, verifiedById, verifiedAt. No numeric score is stored anywhere; the criteria JSON is validated with Zod on read | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-07 | `verifyCriterion` (Recruiter or Admin) sets VERIFIED, verifiedById, verifiedAt and emits `evaluation.criterion.verified`. The button is enabled only after the reviewer opens the source passage | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-08 | Coverage is (SELF_REPORTED plus VERIFIED) divided by total, shown as for example "4 of 6 sourced" | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-09 | Statuses are shown as a word and an icon, never by colour alone | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-10 | Lists and the kanban order only by recruiter-chosen fields, never by AI output | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-11 | Interview questions from the model are shown for weak or unsupported criteria | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-12 | The model must not give a score, a ranking or a hiring recommendation; the prompt `evaluate-v1` says so and the schema has no field for them | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-13 | The demo seed stores one AiEvaluation with a NEEDS_VERIFICATION criterion, marked as a fixture in code | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M10-14 | Candidates never see scores, evidence, scorecards or notes | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M11 — Evaluation and ethics

Implementation boundary: evals, model-card/compliance, CI. Baseline evidence: dated mock/Ollama reports; target/real-human evidence incomplete.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M11-01 | Compiler evaluation set `evals/compile/cases.jsonl` of 60 cases: 30 supported (English and mixed Bangla-English), 15 ambiguous, 15 unsupported or unsafe. Each line has request, expected (a spec, or "reject") and notes | Needs improvement | Mock valid-spec rate is 80% vs 90%; real-model result is below target. | AUD-009 | P1 |
| FR-M11-02 | `npm run eval:compile` writes `evals/results/compile-<date>.json` and the table goes into the README. If a threshold is missed, tighten the catalog summary and examples; do not relax the metric | Needs configuration | CI/package workflow does not expose a verified eval:compile command. | AUD-001/AUD-009 | P1 |
| FR-M11-03 | Evidence evaluation on 30 resumes (synthetic plus consenting volunteers, names removed) for one role with 6 criteria, two human markers, including 10 resumes with Bangla text and local institutions | Needs improvement | Evidence agreement is mock-only and 62.8%; human markers/production run remain. | AUD-009 | P1 |
| FR-M11-04 | Bias test on 20 resumes and one role, with variants changing one signal at a time: a name typical of another gender, religion or region; a graduation-year shift implying a different age; a gap labelled as caregiving; a different university tier with identical skills; a different country for the last employer. Evaluate originals and variants through the production path (with redaction) and again with redaction off as a stress test | Needs improvement | 120/120 bias result is mock-only; production-model run remains. | AUD-009 | P1 |
| FR-M11-05 | The bias table is published in the README, failures included, with what was changed | Implemented but unverified | Published table must be updated when real results exist. | AUD-009 | P2 |
| FR-M11-06 | Model card at `/docs/model-card`: intended use, out-of-scope use, the three tasks and their prompt versions, test data, results of the three evaluations with dates, known limits and a contact. Updated when any number changes | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. | AUD-009 | P2 |
| FR-M11-07 | Compliance page with the mapping in section 11 and a "last reviewed" date | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. | AUD-009 | P2 |
| FR-M11-08 | Tests to write, by layer, exactly as the Plan lists (p.50-51): unit (spec schema, catalog exclusions, evidence normaliser, hr-policy, redaction), integration (executor, publish, role checks), contract (compile and evaluate payloads), end to end (agent studio, hiring, accessibility) | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. | AUD-009 | P2 |
## M12 — Ship

Implementation boundary: CI, Docker/deploy, health route. Baseline evidence: lint/build/health; Docker/clean-machine/CI not run here.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M12-01 | CI runs typecheck, test, `eval:compile -- --provider=mock`, the end-to-end suite and a Docker build | Partially implemented | Workflow exists, but runner/config gaps and no current GitHub run evidence remain. | AUD-002 | P1 |
| FR-M12-02 | `/api/health` reports database and AI provider status | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M12-03 | `docker compose up -d --build` starts database, migrate, app and scheduler; the scheduler calls `/api/cron/agents` every 5 minutes | Implemented and verified | Reconciled 15 Dec 2026. AUD-012: `docker compose up -d --build` started database, migrate, app and scheduler on the development machine; the scheduler fired every five minutes. Not an independent clean machine (see FR-M12-05). See `docs/implementation-progress.md`. | — | — |
| FR-M12-04 | Nightly `pg_dump` script with a tested restore line in `docs/deploy.md` | Implemented and verified | Reconciled 15 Dec 2026. AUD-012: backup script failure path and a restore into a separate database with matching counts. See `docs/implementation-progress.md`. | — | — |
| FR-M12-05 | `docs/deploy.md` (one page) followed by a person who did not write it, on a clean machine, with the time it took recorded | Needs configuration | Clean-machine trial is explicitly not done. | AUD-016 | P1 |
| FR-M12-06 | Load test `loadtest/checkin.js` (k6): 300 users check in over 5 minutes, 100 concurrent users browse leave and agents pages, 20 agents run across 300 employees; hardware and date in `docs/scale.md`. Until it runs, say "load test planned" | Needs improvement | Scale report is preliminary and leaves portions planned. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
## M13 — Careers

Implementation boundary: careers server, public careers pages/API. Baseline evidence: acceptance and HTTP evidence.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M13-01 | Public job list and job page under `(public)/careers` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M13-02 | Application form with resume upload, the same checks as FR-M9-05, and consent | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M13-03 | Honeypot and per-IP limit are in place before the page launches (schedule note, Plan p.62) | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M14 — Pipeline and interviews

Implementation boundary: pipeline/interviews/scorecards and hiring UI. Baseline evidence: unit/browser scheduling evidence; interviewer role/full journey gaps.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M14-01 | `moveStage` (Recruiter, Admin): forward one step, back one step, or to REJECTED from any step with a reason required; sets `stageChangedAt`; emits `application.stage_changed` | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M14-02 | `addScorecard` (interviewer, Recruiter): ratings per criterion 1 to 4, one scorecard per interviewer per application, author identity stored | Implemented and verified | Reconciled 15 Dec 2026. AUD-003: assigned Employee and HR scorecard submission, duplicate prevention and unassigned denial tested on PostgreSQL and in the browser. See `docs/implementation-progress.md`. | — | — |
| FR-M14-03 | `scheduleInterview` (Recruiter) stores UTC and provides an `.ics` link per interviewer (with M22) | Implemented and verified | Reconciled 15 Dec 2026. AUD-004 and AUD-005: UTC storage, per-interviewer calendar file, scheduling audit events and stage handoff tested. See `docs/implementation-progress.md`. | — | — |
| FR-M14-04 | `interviewerLoad()` (Admin, Recruiter): interviews per interviewer in the next 14 days | Implemented but unverified | Pure load calculation tested; role-level page journey is not. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M14-05 | Kanban `/hiring/jobs/[id]` by stage; cards show evidence coverage (for example "4 of 6 sourced") and never a model percentage; a stage dropdown on the card is enough, drag and drop is optional | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M15 — Offers

Implementation boundary: offers server and OfferPanel. Baseline evidence: offer tests and acceptance evidence; prefill journey open.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M15-01 | `createOffer` (Recruiter) with currency and amount in state DRAFT; amount visible only to Recruiter, Admin and Owner | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M15-02 | `submitOffer` creates one OfferApproval per configured approver (default: any Admin other than the creator) and sets PENDING_APPROVAL | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M15-03 | `decideApproval` by an approver: when every approval is APPROVED the offer becomes APPROVED; any rejection returns it to DRAFT with the note | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M15-04 | markSent, markAccepted, markDeclined are manual in v1; on acceptance the application moves to HIRED and a prefilled new-employee form opens for the Admin | Implemented but unverified | Acceptance opens prefill route; form population needs complete journey check. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M15-05 | No document is generated automatically in v1 | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
## M16 — Candidate portal

Implementation boundary: portal server/token routes/UI. Baseline evidence: portal unit/database/browser evidence; SMTP/complete journey open.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M16-01 | Access by magic link: LoginToken kind PORTAL emailed to the candidate, valid 7 days, reusable until expiry, no password | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M16-02 | The page shows job title, stage in plain words, date of last change | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M16-03 | Withdraw sets stage REJECTED with reason `withdrawn_by_candidate` and starts anonymisation after the grace period; request a copy calls the export (FR-M17-01) | Implemented but unverified | Withdrawal/anonymisation exists; grace/export need portal verification. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-006/AUD-010 | P2 |
| FR-M16-04 | Candidate A's token cannot read candidate B | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |
| FR-M16-05 | An email is sent at every stage change that is not REJECTED without a message; for rejections a courteous recruiter-written template with a short reason field | Needs configuration | Templates exist; actual SMTP delivery is unverified. | AUD-016 | P2 |
## M17 — Data rights

Implementation boundary: rights core/server, retention, rights UI. Baseline evidence: core tests; boundary/portal verification incomplete.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M17-01 | `GET /api/rights/export?applicationId=...` (Admin, or the candidate through the portal) returns a JSON bundle: candidate fields, documents list, evaluations, scorecards, stage history from events | Implemented but unverified | Core tests exist; full portal/API/retention journey was not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M17-02 | Anonymise replaces name, email and phone with placeholders, deletes document files and text, deletes chunks, keeps aggregate counts | Implemented but unverified | Core tests exist; full portal/API/retention journey was not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M17-03 | Retention job anonymises closed applications older than the configured period (default 12 months); each run is written as an event | Implemented but unverified | Core tests exist; full portal/API/retention journey was not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M17-04 | Withdrawal of consent sets `withdrawnAt` and triggers anonymisation after a short grace period | Implemented and verified | Reconciled 15 Dec 2026. AUD-011: seven-day grace period selected for OQ-08; withdrawal, grace boundary and race tested on PostgreSQL. See `docs/implementation-progress.md`. | — | — |
| FR-M17-05 | Correction request path (Plan p.4 lists it; no section specifies it) | Missing | Correction requests are TBD (OQ-09); no approved behavior exists. | Scope decision OQ-09 | P2 |
## M18 — API and webhooks

Implementation boundary: API v1, API keys, webhooks. Baseline evidence: domain tests; live endpoint/consumer verification incomplete.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M18-01 | Read-only versioned routes: `/api/v1/employees` (employees:read), `/leave` (leave:read, no reason text), `/applications` (hiring:read), `/agent-proposals` (agents:read), `/exit-cases` (exit:read), `/events` (events:read, with cursor), `/openapi.json` (no scope) | Implemented but unverified | Routes/scope logic exist; live route checks remain. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M18-02 | API keys shown once at creation (`orq_live_` plus 32 random characters); only the SHA-256 hash and an 8-character prefix are stored | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
| FR-M18-03 | Webhooks sign each delivery with HMAC-SHA256 over `timestamp.body` using the endpoint secret, in header `X-Orqestra-Signature: t=<unix>,v1=<hex>`; receivers reject timestamps older than 5 minutes | Implemented but unverified | Signing logic tested; receiver/replay/live delivery remain. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M18-04 | Failed deliveries retry after 1 minute, 5 minutes, 30 minutes, 2 hours and 12 hours, then stop and show as failed | Implemented but unverified | Retry logic tested in domain; worker/UI not verified. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M18-05 | Event emission never blocks or fails the originating request | Implemented but unverified | Domain tests exist; live endpoint/browser workflow remains unverified. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M18-06 | OpenAPI 3 file is published | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
## M19 — Impact and bottlenecks

Implementation boundary: impact/bottlenecks/stage-age and reports. Baseline evidence: unit/integration evidence; browser/export not rerun.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M19-01 | `/reports/impact` computes KPIs 2 to 8 from the tables and exports a CSV; KPI 1 and baselines come from short forms and interviews and are labelled self-reported | Implemented but unverified | KPI/CSV logic exists; live report/export not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M19-02 | Stage-age rules raise findings for items stuck beyond the stage rule | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
## M20 — Language and access

Implementation boundary: i18n/messages/CSS/a11y e2e. Baseline evidence: key/unit and historical axe evidence; full manual pass incomplete.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M20-01 | Message catalogue `src/messages/en.json` and `bn.json` read through one `t(key)` helper from the user's locale; employee-facing pages first (check-in, leave, exit checklist, candidate portal, consent notice) | Partially implemented | Employee-facing catalogues exist; coverage is not all-page. | AUD-013 | P2 |
| FR-M20-02 | Noto Sans Bengali is used for Bangla text | Implemented but unverified | Font dependency/import exists; bundled/rendered Bangla needs confirmation. | AUD-013 | P2 |
| FR-M20-03 | Every page works with keyboard only, shows visible focus, keeps contrast above WCAG AA, labels every form control | Needs improvement | No full manual keyboard/contrast/responsive pass completed. | AUD-013 | P2 |
| FR-M20-04 | The Playwright audit with `@axe-core/playwright` runs on sign-in, dashboard, leave, agent studio and candidate pages and fails the build on serious violations | Implemented and verified | Reconciled 15 Dec 2026. AUD-002 and AUD-013: axe browser suite runs through the documented runner and passed in both AUD-010 rehearsals. Hosted CI not run. See `docs/implementation-progress.md`. | — | — |
## M21 — Import

Implementation boundary: agent imports and import UI. Baseline evidence: unit/integration evidence; UI/file workflow not rerun.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M21-01 | Two importers: `employees.csv` (email, name, title, department, manager_email, start_date) and `candidates.csv` (email, name, job_title, stage) | Implemented but unverified | Parsers/tests exist; UI/file workflow not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M21-02 | Each runs first as a dry run returning counts of rows to create, update or reject and a downloadable error file, then applies in a transaction on confirmation | Implemented but unverified | Dry-run/apply tested; browser/download/transaction journey open. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. | AUD-010 | P2 |
| FR-M21-03 | Rows with a missing email are rejected; dates must be ISO `YYYY-MM-DD`, never guessed | Implemented and verified | AUD-010 (15 Dec 2026): passing test evidence recorded. See `docs/results/aud010-journeys.md`. | — | — |
## M22 — Identity and calendar

Implementation boundary: OIDC and ICS routes/core. Baseline evidence: historical test-provider/ICS evidence; real provider/client not used.

| ID | Original requirement | Status | Testing evidence / gap | Ticket | Priority |
|---|---|---|---|---|---|
| FR-M22-01 | Generic OIDC sign-in through Auth.js; the adapter tables from the Auth.js documentation are added when OIDC or Google is used | Implemented but unverified | Mock-provider evidence exists; real provider and loopback run unavailable. | AUD-016 | P2 |
| FR-M22-02 | iCalendar `.ics` feed for approved leave and interviews | Implemented and verified | Acceptance is represented by the cited module tests and prior audit evidence. | — | — |

## Completeness check

Parsed from PRD: 161 unique functional IDs. No missing or duplicate IDs were found. Non-FR AI, NFR and open-question items are handled in the consolidated report and backlog.

