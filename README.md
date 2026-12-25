# Orqestra

HR and hiring for small companies, in one web app with two doors.

- **The office** (`/work`): people, attendance, leave, exit handover, tasks and projects, messages, files, announcements, hiring, AI agents, reports, and **Orqi**, an assistant that answers from your own data.
- **The public jobs site** (`/`, `/jobs`): anyone can read open roles, make a candidate account, apply with a résumé, and take a short **AI interview by voice or text**. A person, never the AI, makes every hiring decision.

Built with Next.js 16 (App Router), React 19, Prisma 7 on PostgreSQL, and Tailwind 4. A Tauri desktop shell is optional.

**Live demo:** https://orqestra-mu.vercel.app (sample company, one-click sign-in as Super Admin, HR Admin, Employee or Candidate).

**Contents:** [Features](#1-features) · [Roles](#2-roles) · [Quick start](#3-quick-start) · [Site modes](#4-site-modes) · [Configuration](#5-configuration) · [Pages](#6-pages) · [HTTP endpoints](#7-http-endpoints) · [AI](#8-how-the-ai-works) · [Settings](#9-settings) · [Security](#10-security) · [Deploying](#11-deploying) · [Code map](#12-code-map) · [More docs](#13-more-documentation)

---

## 1. Features

### The office

| Area | What it does |
| --- | --- |
| **Dashboard** | Today at a glance: who is in, late, on leave, pending requests, attendance trend, teams, open roles, recent activity. The page frame shows instantly; the numbers fill in. |
| **People** | Directory with search, departments, managers, status, profile photos, CSV import, account invites. Department merges keep history. |
| **Attendance** | Check in and out, late detection from the company's work policy, month views, team view for HR. |
| **Leave** | Leave types and yearly balances, requests, approval with a note, a calendar of who is away, a personal calendar feed (`.ics`). |
| **Exit handover** | An exit case per leaving person with a task list, a successor, warnings when the handover is behind, and data retention afterwards. |
| **Tasks** | Assign work, accept or decline, submit for review, approve or send back. Overdue and on-time rates in the monitor. |
| **Projects** | Anyone can start a project and invite people. Invitees accept or decline (with a reason). Tasks move To do → In progress → In review → Done, with a board, team, discussion and about tab. |
| **Messages** | Plain chat-style messaging. The list shows who and which department; write to people or a whole department, reply to everyone, per-person delete. |
| **Files** | Share a file with colleagues (stored on the FTP server or in the database). |
| **Announcements** | Post to everyone, with an approval step for non-admins. Unread counts. |
| **Hiring** | Jobs (new jobs go on the website at once, with an On website / Hidden switch), applications, interviews, scorecards, offers with approval, a stage pipeline board, evidence-checked AI review, per-job AI interview settings. **Best evidence first**: applicants ordered on each job with the reasons (no score). **Let the candidate choose**: offer 2 to 5 interview times and the candidate books one. **Offer letters**: start date, reply-by date and terms, a PDF letter, emailed to the candidate, who accepts by typing their full name or declines. |
| **Website Audience** | Everyone who signed up on the jobs site, with their applications and contact details. |
| **Agents** | Describe a watcher in plain words ("tell me when someone is late three days in a row"). It compiles to a checked workflow, runs on a schedule, and proposes actions that a person approves. Includes API keys and webhooks. |
| **Notifications** | A bell on every page and a `/notifications` list: leave decisions, tasks, project invites, offer approvals, interviews, new applications, advances and payslips. Daily reminders for work that is due or overdue and for leave that has waited two days. Important ones are also emailed (each person can turn that off). |
| **Reports** | Attendance, leave, hiring funnel, payroll and headcount, shown on screen and downloadable as CSV or PDF (every download is logged). Plus the agent impact report. |
| **Logbook** | Every important action (who, what, when), including company-wide questions asked to Orqi. Super Admin only. |
| **Orqi** | The assistant. See [How the AI works](#8-how-the-ai-works). |
| **Settings** | Work policy and holidays, company name and logo, AI connection (endpoint, key, model, limits; no drop-downs), AI interview switches (on/off, voice, typing, read aloud), database, email, FTP, website, data rights. See [Settings](#9-settings). |

### The public jobs site

- Landing page with search and filters, one page per role, candidate sign-up with email confirmation, password reset, "my applications".
- **AI interview room**: full screen, one question at a time, answer by voice (runs on the candidate's own device) or by typing.
- **My applications**: pick an interview time from the ones offered, see the booked interview, read the offer letter (PDF) and accept or decline it.
- A private status page per application, reached by an emailed link, with "request a copy of my data" and withdraw.
- An older account-free application form at `/careers`.
- Can be switched off by the Super Admin.

### Across the whole product

- Three office roles plus outside candidates, enforced on every page and server function (see [Roles](#2-roles)).
- Single sign-on through any OpenID Connect provider (optional), email through Brevo (optional), an outbox when no email is set up.
- Read-only JSON API with scoped keys, signed webhooks, calendar feeds.
- Privacy: consent records, data export, anonymisation and retention for candidates.
- Public demo mode with a floating "Demo" island for switching person, locked outbound settings and a daily reset.
- Desktop window (Tauri) that runs the app locally in fast production mode.

---

## 2. Roles

| Role | Signs in at | Can do |
| --- | --- | --- |
| **Super Admin** | `/super-admin` (or `/work`) | Everything HR can, plus company settings: logo, website switch, AI connection, database, email, FTP, accounts, data rights, logbook. |
| **HR Admin** | `/admin` | People, departments, attendance, leave decisions, hiring, exit cases, agents, reports, announcements, task monitor. |
| **Employee** | `/employee` | Own portal: check in and out, leave, tasks and projects, assigned interviews, messages, files. |
| **Candidate** | `/jobs/sign-in` | Browse jobs, apply, take the AI interview, see own applications. Separate accounts. Never sees the office. |

Roles and permissions live in `src/lib/roles.ts` (`NAV_ACCESS` for menu items, `PERMISSIONS` for actions). Every server function checks the caller's role itself; hiding a button is never the only protection.

---

## 3. Quick start

Use Node 24 and a PostgreSQL database. Node 24 is used by the Docker image and the documented load test.

```bash
npm install
cp .env.example .env            # the defaults are enough to start
npm run dev                     # http://127.0.0.1:3000
```

The first visit opens **company setup**. It asks for the database URL (local, or online such as Neon, Supabase, Railway; press **Test** first), the company details and the first Super Admin, then an AI connection (a local one like Ollama, a cloud one like OpenAI, Claude, OpenRouter or Groq, or the built-in sample AI). Setup creates the tables itself. After setup the chosen database is remembered.

For a local demonstration, download and extract the source package, install and start Docker Desktop (or Docker Engine with Compose), open a terminal in the extracted folder, and run `sh start-local.sh`. On Windows, use a WSL terminal with Docker Desktop's WSL integration. The first build takes several minutes. Open the displayed setup URL and enter the `SETUP_KEY` from `tenants/local/.env`; keep that file private. Run the same command again to restart the stack, and keep the extracted folder for its configuration. If port 3000 is already in use, set `ORQESTRA_PORT=3001` on the first run. Docker stores PostgreSQL and uploaded files in persistent volumes. The default AI provider is a mock: configure a real provider, such as Ollama reachable from Docker, before using real AI features. A saved timeout in Settings → AI overrides task defaults; allow at least 60000 ms for local Ollama evidence checks. This is a source-based setup, not a native installer.

For a company running its own Docker stack, `./deploy/setup-company.sh` guides the operator through a local-only installation or a public HTTPS address. After setup, a Super Admin can see or change the candidate portal address under **Settings → Website**. A public address requires separately configured DNS, hosting and HTTPS; localhost is only accessible from that computer. See [self-hosted company setup](docs/deploy.md#a-stack-per-customer).

### Slow, or the computer freezes? Use production mode

`npm run dev` compiles every page the first time you open it (10 to 40 seconds, 1 GB or more of memory). Once company setup is done, run the built app instead:

```bash
npm run local          # builds once (about a minute), then serves on http://127.0.0.1:3000
npm run local:start    # next time, skip the build unless the code changed
```

Typically about 320 MB and pages in 5 to 70 ms. Stop any `npm run dev` first (same port). Use `npm run dev` only when changing code and for the very first setup, which is limited to development mode.

**Database far away?** Every question to an online database costs one round trip (about 0.25 s from Dhaka to a US region). Orqestra batches its questions and caches slow-changing data for a few seconds, so a page costs one or two round trips. Pick the database region closest to the server, and run the server in the same region as the database.

### Try the demo locally

```bash
DEMO_SITE=1 npx tsx --require ./scripts/server-only-stub.cjs scripts/seed-demo-site.ts   # fills an EMPTY database once
DEMO_SITE=1 npm run dev
```

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on 127.0.0.1:3000 (Turbopack). |
| `npm run local` / `local:start` | Build and serve in production mode on this computer. |
| `npm run build` / `npm start` | Production build and server (for hosting). |
| `npm run lint` · `npm run typecheck` | ESLint · route types plus TypeScript. |
| `npm test` | Unit tests (Vitest). No database needed. |
| `npm run e2e` | Browser tests on a throwaway database (needs PostgreSQL and `npx playwright install chromium`). |
| `npm run reset-password` | Reset a person's password from the terminal. |
| `npm run mail:outbox` | Print the messages kept in the local outbox. |
| `npm run seed:demo` | Wipe and seed the configured database. **Disposable databases only.** |
| `npm run demo:setup` | Local single-operator demo database (needs `DEMO_ENABLED=1`). |
| `npm run tauri:dev` / `tauri:build` | Desktop window (needs Rust). `tauri:dev` starts the app itself, in fast production mode once the company is set up. `ORQESTRA_MODE=prod` or `dev` overrides. |
| `npm run vercel-build` | What Vercel runs: migrate, seed demo data if `DEMO_SITE=1`, build. |

---

## 4. Site modes

| Mode | How | Result |
| --- | --- | --- |
| **Paths** (recommended) | `NEXT_PUBLIC_SITE_MODE=paths` | One address. `/` is the public jobs site, `/work` the office sign-in, and `/work/<page>` an alias of `/<page>`. |
| **Two hosts** | `WORK_HOST=work.company.com` and `PUBLIC_HOST=company.com` | Staff on the work host. The public host serves only `/jobs`, `/careers` and `/interview`. |
| **Single** (default) | neither set | One site; `/` is the office sign-in. |
| **Public demo** | `DEMO_SITE=1` | The whole deployment is the seeded sample company. |

Routing lives in `src/proxy.ts` and `src/lib/site-hosts.ts`. Until the office is set up, or when the Super Admin switches the website off, visitors see "This website is not available yet" rather than the setup screen.

---

## 5. Configuration

`.env.example` lists everything in one short file. Only two values are required. The full table with defaults is in [docs/deploy.md](docs/deploy.md#environment-variables).

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes (or chosen in setup) | PostgreSQL connection. `DATABASE_URL_UNPOOLED` is the direct connection for migrations on Vercel + Neon. |
| `APP_URL` | yes | The address people open the app at, used in emails and links. |
| `AUTH_SECRET`, `CRON_SECRET` | no | Session signing and scheduled-job secrets. Left empty, Orqestra makes them on first start and keeps them in `storage/.secrets.json` (owner-only). **Set them yourself on Vercel or with `STORAGE_DRIVER=db`**, where the disk does not last. |
| `SETUP_KEY` | production servers | First-time setup on any production server stays locked until this is set. Not needed when setup runs on your own computer. |
| `NEXT_PUBLIC_SITE_MODE`, `WORK_HOST`, `PUBLIC_HOST` | no | [Site modes](#4-site-modes). |
| `STORAGE_DRIVER` | no | `local` (disk, default) or `db` (database; required on Vercel). |
| `AI_PROVIDER`, `AI_SERVICE_URL`, `AI_SERVICE_TOKEN`, `AI_MODEL_*` | no | AI backend. Usually set in Settings → AI instead, which wins. |
| `BREVO_API_KEY`, `MAIL_FROM` | no | Real email through Brevo's API. Usually set in Settings → Email. No SMTP. |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_NAME` | no | Single sign-on. |
| `DEMO_SITE` | no | `1` makes the deployment the public sample company. **Never on a real company's database**: the daily reset wipes it. |
| `TRUSTED_PROXY_HOPS` | no | How many proxies you run in front of the app (default 1), for per-address rate limits. |

---

## 6. Pages

### Public (no sign-in)

| URL | What it is |
| --- | --- |
| `/` (paths mode) or `/jobs` | Landing page: search, open roles with filters, how hiring works. |
| `/jobs/<jobId>` | One role: description, requirements, apply panel. |
| `/jobs/sign-up` · `sign-in` · `verify` · `forgot` | Candidate account: create, sign in, confirm email or set password, reset password. |
| `/jobs/me` | The candidate's applications and their status. |
| `/interview/<applicationId>` | The AI interview room (full screen). The old `/jobs/me/interview/<id>` redirects here. |
| `/jobs/closed` | "Not available yet" (site off or office not set up). |
| `/careers`, `/careers/<jobId>` | The account-free application form. |
| `/portal/<token>` | A candidate's private status page from an emailed link, with "request a copy of my data". |
| `/docs`, `/docs/model-card`, `/docs/compliance` | Public documentation, including how the AI screening works and its limits. |

### Office sign-in and setup

`/work` (shared staff sign-in), `/super-admin`, `/admin`, `/employee` (legacy role-specific sign-in links), `/forgot-password`, `/set-password`, `/setup` (first-run company setup; on a production server it needs `SETUP_KEY`), `/dev-login` (development only). Staff accounts are invited by an administrator; candidate self-registration is separate at `/jobs/sign-up`.

### Office (signed in)

| Area | URLs | Who |
| --- | --- | --- |
| Overview | `/dashboard` | HR Admin, Super Admin |
| People | `/employees`, `/employees/new`, `/employees/<id>`, `/departments` | HR Admin+ |
| Time | `/attendance` (team), `/leave/team` | HR Admin+ |
| Employee portal | `/portal`, `/portal/attendance`, `/portal/leave`, `/portal/tasks`, `/portal/interviews` | Employee |
| Hiring | `/hiring`, `/hiring/jobs/new`, `/hiring/jobs/<id>`, `/hiring/applications/<id>`, `/pipeline` | HR Admin+ |
| Website Audience | `/work/audience`, `/work/audience/<id>` | HR Admin+ |
| Exit handover | `/exit`, `/exit/new`, `/exit/<id>` | HR Admin+ (people involved can see their own tasks) |
| Tasks | `/tasks` (monitor), `/tasks/new`, `/tasks/<id>` | All signed in; the monitor is HR Admin+ |
| Salary | `/salary` (your own pay, payslips, payment account, advances), `/salary/people`, `/salary/people/<id>`, `/salary/payroll`, `/salary/payroll/<yyyy-mm>`, `/salary/advances`, `/salary/payslips/<id>` | Everyone sees only their own `/salary` and the payslips of paid runs. HR Admin and Super Admin also get People, Payroll and Advances |
| Projects | `/projects`, `/projects/new`, `/projects/<id>` | All signed in; HR Admin+ can open any project |
| Messages | `/inbox`, `/inbox/new`; agent proposals at `/inbox/proposals` | All signed in |
| Files | `/files` | All signed in |
| Announcements | `/announcements`, `/announcements/new` | HR Admin+ to post, all to read |
| Orqi | `/assistant` (also a floating button on every page) | All signed in |
| Agents | `/agents`, `/agents/studio`, `/agents/import`, `/agents/integrations`, `/agents/review/<versionId>` | HR Admin+ |
| Reports | `/reports` (pick a report, CSV or PDF), `/reports/impact` | HR Admin+ |
| Notifications | `/notifications` (and the bell) | All signed in |
| Logbook | `/logbook`, `/logbook/accounts`, `/logbook/system`, `/audit` | Super Admin |
| Settings | `/settings` (tabs), `/settings/data`, `/settings/database` | General: HR Admin+; other tabs: Super Admin |

**Projects.** Any signed-in person can start a project and invite colleagues. Each invitee gets a request (and a message) and joins only by accepting; declining needs a reason. The creator leads and can name more leads. Project tasks start as **To do**, move to **In progress** when the person presses Start, to **In review** when submitted, and to **Done** when the named reviewer, a lead or an Admin approves (or sends it back with a note). A project can be put on hold, completed (only with no open task) or cancelled. Rules: `src/lib/projects.ts`, `src/lib/work-tasks.ts`; server: `src/server/projects.ts`, `src/server/work-tasks.ts`.

**Salary and payroll.** Pay is in whole taka. A salary is a basic amount plus named allowances (house rent, medical...) and named monthly deductions (provident fund, tax...), starting on a date; the history of these is the person's pay history. HR Admin proposes a change for an employee and a Super Admin approves it before it counts; a Super Admin sets anyone's pay directly, and nobody can approve a change to their own pay. A payroll run for a month is prepared by HR from the package in force on the last day of the month, the month's attendance and approved leave: an absent day or an unpaid-leave day takes off one working day's pay (gross divided by the month's working days), and someone who joined or left mid-month is paid only for the days employed. HR can add a bonus, overtime, reimbursement or fine to a draft payslip. The Super Admin approves the run (blocked while any payslip has net pay below zero), HR marks it paid with a payment reference, and only then do people see their payslip. Marking it paid also takes the month's instalment off any salary advance. An employee can ask for an advance of up to three months of basic, repaid in 1 to 12 equal instalments; HR answers an employee's request and a Super Admin answers anyone else's, and nobody answers their own. Employees save their own payment account and see only its last four digits afterwards; HR confirms it, and any change needs confirming again. Events in the logbook name who did what but never an amount. Rules: `src/lib/salary.ts`; server: `src/server/salary.ts`; the demo's sample pay is `src/server/demo/seed-pay.ts`.

---

## 7. HTTP endpoints

Server Actions (form buttons) are not listed; these are the real routes in `src/app/**/route.ts`.

### Downloads and the bell

| Method and path | Who | What it does |
| --- | --- | --- |
| `GET /api/reports/<kind>?format=csv\|pdf&month=&year=` | HR Admin+ | `attendance`, `leave`, `hiring`, `payroll` or `headcount`. Logged as `data.exported`. |
| `GET /api/salary/payslips/<id>` | The owner once paid; HR Admin+ always | A payslip as a PDF. |
| `GET` / `POST /api/notifications` | Signed in | The person's own latest notifications and unread count; mark one or all as read. |

### Health and public intake

| Method and path | Who | What it does |
| --- | --- | --- |
| `GET /api/health` | Anyone | `{status, database, ai}`; 503 when the database is down. Names the AI provider, never calls it. |
| `POST /api/jobs/apply` | Signed-in candidate | Apply to a job (multipart: `jobId`, `phone`, `note`, `resume` PDF/DOCX up to 5 MB, `consent`). Rate limited. |
| `POST /api/careers/apply` | Anyone | The account-free form. Consent required; same checks and limits. |
| `POST /api/applications` | HR Admin+ | Add an application by hand. |
| `GET /portal/<token>/data` | Holder of the emailed link | JSON copy of everything held about that application. |
| `GET /api/offers/<applicationId>/letter` | HR Admin+, or the candidate once the offer is sent | The offer letter as a PDF. |

Uploads must declare their size (chunked uploads get 411) and are refused above the limit (413).

### Hiring evidence and data rights

| Method and path | Who | What it does |
| --- | --- | --- |
| `POST /api/evaluations` | HR Admin+ | Body `{applicationId}`. Runs the evidence-checked review. No score field exists anywhere in the reply. |
| `GET /api/evaluations?applicationId=` | HR Admin+ | The latest review, or 404. |
| `GET /api/data/export?applicationId=` or `?candidateId=` | HR Admin+ | Everything held about a candidate, as JSON (`/api/rights` is the older name). |
| `GET /api/interviews/<id>/ics` | Its interviewers, HR Admin+ | A calendar file for one interview. |

### People, files and branding

| Method and path | Who | What it does |
| --- | --- | --- |
| `GET /api/employees/<id>/photo` | Signed in | An employee's profile photo. |
| `GET /api/export/employees` | Super Admin | All employees as CSV (logged). |
| `GET /api/branding/logo` | Public | The company logo. |
| `POST /api/share` · `GET /api/share/<id>` | Signed in · sender and recipients | Upload and download a shared file. |
| `GET /reports/impact/export` | HR Admin+ | The impact report. |
| `GET /api/ics/<token>` | Holder of the token | A personal calendar feed (leave, interviews). Rate limited. |

### Single sign-on (optional)

`GET /api/auth/oidc/start?role=` begins sign-in with the `OIDC_*` provider; `GET /api/auth/oidc/callback` finishes it, only for people who already have an account.

### Public demo only

`GET /api/demo/enter?as=SUPER_ADMIN|ADMIN|EMPLOYEE|CANDIDATE` signs the visitor in as that sample person. It is 404 unless `DEMO_SITE=1`, and refuses cross-site requests.

### Scheduled jobs

Send `Authorization: Bearer <CRON_SECRET>` (or `x-cron-secret`). A wrong or missing secret gets 401.

| Path | Schedule in `vercel.json` | What it does |
| --- | --- | --- |
| `/api/cron/agents` | daily 03:00 | Runs due agents, sends the weekly briefing, runs retention, and sends the daily reminders (due and overdue work, leave waiting two days). Self-hosted: every 5 minutes is better. |
| `/api/cron/retention` | run by the job above | Anonymises candidate data past its retention period. |
| `/api/cron/demo-reset` | daily 02:30 | Only with `DEMO_SITE=1`: wipes and reseeds the sample company. 404 elsewhere. |

### Read-only API for other systems

`GET /api/v1/<resource>` with `Authorization: Bearer <key>`. Create keys under **Agents → Integrations**.

| Resource | Scope | Returns |
| --- | --- | --- |
| `employees` | `employees:read` | Employee directory |
| `leave` | `leave:read` | Leave requests: status and dates |
| `applications` | `hiring:read` | Applications and pipeline stages |
| `agent-proposals` | `agents:read` | Agent proposals and decisions |
| `exit-cases` | `exit:read` | Exit cases |
| `events` | `events:read` | The audit event stream |

Paging: `?limit=1..100` (default 50), `?cursor=`. Errors: 401 no or bad key, 403 missing scope, 400 bad paging, 404 unknown resource, 429 too many requests, 503 unavailable. Description: `GET /api/v1/openapi.json`. `GET /api/exit` is a placeholder (501).

---

## 8. How the AI works

The AI never scores, ranks or rejects anyone, and nothing it says changes a record.

### The written and spoken interview

1. A candidate applies on `/jobs/<jobId>`. If the job has "AI interview" on, they get a "Received" email and an "Your interview is ready" email (in the demo these appear in Settings → Email).
2. On `/interview/<applicationId>` they choose **Talk it through** (voice) or **Type my answers**.
3. The interviewer asks one question at a time. Each job sets the number of questions, the language, the style and extra instructions for the interviewer (Hiring → the job).
4. **Voice runs on the candidate's own device**; no audio is uploaded. **Piper** reads each question aloud (the browser's voice is the fallback). **Whisper** turns the spoken answer into text the candidate can edit before sending. Models are about 150 MB, downloaded once and cached. Code: `src/lib/voice/`, `src/components/jobs/InterviewRoom.tsx`.
5. Only text is sent to the server (`src/server/hiring/ai-interview.ts`). Staff read the answers on the application page.

### Evidence-checked review

For an application, the AI lists strengths, concerns and questions, and for each job criterion quotes the exact line of the résumé that supports it. Orqestra checks every quote against the document and flags any it cannot find. Personal details are removed from résumés before the model sees them (`src/server/ai/redact.ts`). It needs the candidate's consent.

### Best evidence first

On a job page, open applicants are put in order using only the evidence against that job's own criteria: how many must-haves the CV check found (and how many a person confirmed), then the AI interview, then interviewers' ratings. Every row says why in plain words and names the gaps. There is no score or percentage, nothing about the person is used (name, age, gender, school, address), real ties are marked "too close to call", and it only orders: a person decides who moves on.

### Orqi, the assistant

A chat on every signed-in page and in the menu. It answers from the person's own data, and for HR Admin and Super Admin from the whole company: attendance, leave, tasks, people, hiring and exit cases.

- It looks things up with **read-only tools** (`src/server/assistant/tools.ts`). Each tool calls the same permission-checked server functions the pages use, so Orqi can never show more than the person could open themselves.
- **An employee's Orqi has only their own data and public company information.** Three separate checks enforce it: the tool list the model sees, a guard that refuses an admin tool for a non-admin, and the permission check inside each server function.
- It cannot change, approve or send anything; it points to the right page instead.
- Company-wide lookups are recorded in the logbook as "asked the assistant" (the tools used, never the question or the answer).
- Limits: 8 questions a minute and 40 a day per person (120 for HR Admin and Super Admin), and it counts against the company's daily AI allowance.
- With no AI service connected, a simple offline keyword assistant answers (the demo uses it). With a real model it understands free-form questions.

### Agents

Plain-language watchers that compile to a validated workflow, run on a schedule, and only **propose** actions that a person approves. Details: `src/server/agents/`, `docs/`.

---

## 9. Settings

| Tab | What you set |
| --- | --- |
| General | Work policy (weekend days, working hours, grace period), holidays, leave types. HR Admin can edit this tab too. |
| Company | Name, logo (PNG, JPEG or WebP up to 2 MB). Saving asks for your password again. |
| AI | Provider (sample, HTTP/OpenAI-compatible, Ollama, Anthropic), address, key, model, optional embedding model, with **List models** and **Test** buttons. The key never goes back to the browser. |
| Database | Check the connection, move the office to another PostgreSQL database. |
| Email | **Brevo** (API key and a verified sender, then Test connection), or the local outbox where nothing is emailed. In the demo this tab is the **Demo mailbox**. |
| FTP | The server used by file sharing. Without it, files go in the database or `storage/`. |
| Website | Turn the public jobs site on or off; edit its headline, intro, about text and contact. |
| Access | Pointer to the Employees page (invite people, change roles, deactivate) and the logbook. |

In the public demo the AI, Database, Email, FTP, Website, Company, API key, webhook and data-removal settings are locked on purpose.

---

## 10. Security

- **Sessions:** signed, httpOnly, same-site cookies; sessions are stored hashed and revoked on sign-out, password change, role change or deactivation. Sign-in is throttled per address and per account.
- **Secrets at rest:** the AI, FTP and email settings are sealed with AES-256-GCM before they are stored (in files or in the database), and older plain ones are sealed the first time they are read.
- **Setup lock:** first-time setup on any production server stays locked until `SETUP_KEY` is set.
- **Headers:** every response carries `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a referrer policy, a permissions policy, and HSTS in production.
- **Uploads:** size declared and capped before reading, type sniffed from the file's own bytes, résumés checked for zip bombs.
- **Outbound requests:** webhooks go only to public HTTPS addresses (resolved and pinned); AI calls do not follow redirects and replies are size-capped.
- **Privacy:** consent records, data export, anonymisation and retention; logs never carry résumé or interview text.
- **Known gaps:** the script content-security-policy is not set yet; rate-limit counters are per server instance; AI, FTP and email secrets are encrypted at rest with a key derived from `AUTH_SECRET` (changing `AUTH_SECRET` makes them read as unset, so they are asked for again); FTP over TLS does not verify certificates.

---

## 11. Deploying

- **Vercel**: `vercel.json` and the `vercel-build` script are ready. Connect a Neon (or any PostgreSQL) database, set `DATABASE_URL`, `AUTH_SECRET`, `CRON_SECRET`, `APP_URL`, `STORAGE_DRIVER=db`, `SETUP_KEY`, and optionally `NEXT_PUBLIC_SITE_MODE=paths`. Functions run in `iad1` (set in `vercel.json`): keep them in the same region as the database. Limits: request bodies over about 4.5 MB fail, the free plan allows daily cron jobs only. Step by step: [docs/deploy.md](docs/deploy.md#vercel).
- **Docker**: `docker-compose.yml` runs the app with PostgreSQL. See [docs/deploy.md](docs/deploy.md).
- **Backups**: `deploy/backup.sh`. **A second company** on its own database: `deploy/new-tenant.sh`.
- **Desktop**: `npm run tauri:build` makes a window that loads the app (set `ORQESTRA_URL` to use a deployed one, with `/work` on the end: `https://yoursite.com/work`). It opens on the staff entrance: "Hello" and company setup on a first run, then the normal login. `/` stays the public jobs site on the web. Inside the desktop window, candidate pages (`/`, `/jobs`, `/careers`, `/interview`, tracking links) are blocked and send you back to `/work`.
- **The public demo** is a Vercel project with `DEMO_SITE=1`, a Neon database, and a daily reset at 02:30 UTC.

---

## 12. Code map

```
src/app/            Next.js routes. (auth) sign-in, (app) the office, (public) jobs and careers, api/ HTTP routes
src/components/     UI: jobs/ (public site, interview room), assistant/, layout/, settings/, mail/, agents/ ...
src/lib/            Pure code with unit tests: roles, leave and attendance rules, routing, formatting, voice/
src/server/         Server-only code: hr/ (people, leave, attendance, exit), hiring/, agents/, ai/ (providers:
                    mock, http, ollama, anthropic), assistant/ (Orqi), org/, demo/, session.ts, guard.ts, throttle.ts
src/proxy.ts        Request routing for the site modes
src/env.ts          Checks environment variables at start-up
prisma/             schema.prisma and migrations/
scripts/            seed-demo-site, dev-server (desktop), mail-outbox, reset-password, e2e runner
public/             Static files, including the demo's profile pictures (demo-avatars/)
e2e/, evals/, loadtest/   Browser tests, AI quality evaluations, load test
src-tauri/          Desktop shell
docs/               Deployment, architecture, per-area notes
```

**Data model** (`prisma/schema.prisma`):
- Company and people: `Organisation`, `OrgPolicy`, `Holiday`, `User`, `AuthSession`, `OidcIdentity`, `Department`, `Employee`, `Attendance`, `LeaveType`, `LeaveRequest`, `ExitCase`, `ExitTask`, `WorkTask`, `Project`, `ProjectMember`, `WorkComment`, `SalaryRevision`, `PaymentAccount`, `PayrollRun`, `Payslip`, `SalaryAdvance`, `Announcement`.
- Hiring: `Job`, `Candidate`, `CandidateSession`, `Application`, `Document`, `DocumentChunk`, `ConsentRecord`, `AiEvaluation`, `AiInterview`, `AiInterviewTurn`, `Scorecard`, `Interview`, `Offer`, `OfferApproval`.
- Agents and integrations: `AgentDefinition`, `AgentVersion`, `AgentRun`, `AgentProposal`, `AiCallLog`, `ApiKey`, `WebhookEndpoint`, `WebhookDelivery`.
- Messages and files: `Mail`, `MailRecipient` (the messages), `SharedFile`, `SharedFileRecipient`, `StoredBlob` (files and settings when there is no disk, as on Vercel).
- Audit: `Event` (every important action), `LoginToken`.

---

## 13. More documentation

| File | What is in it |
| --- | --- |
| `docs/deploy.md` | Deployment, every environment variable, Vercel, demo mode. |
| `docs/access-architecture.md` | The roles mapped to routes and server modules. |
| `docs/scale.md`, `loadtest/` | Load testing. |
| `docs/results/` | Per-area notes and the requirements each covers. |
| `PRD.md`, `design.md` | Product requirements and the design system. |
| `evals/README.md` | How AI quality and bias are tested. |

**Known differences from the original plan:** sessions use the app's own signed cookie rather than Auth.js (OIDC is implemented directly); `npm run seed` adds nothing to a real database; real AI providers were tested against a fake endpoint and a local Ollama, not a paid cloud service. GitHub Actions runs the project's verification workflows; run `npm run typecheck`, `npm run lint` and `npm test` locally as appropriate before merging.
