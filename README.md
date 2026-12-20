# Orqestra

Orqestra is one web app with two doors:

- **The office** (`/work`): where a company's people run HR. Employees, attendance, leave, exit handover, hiring with evidence-checked screening, internal mail, file sharing, tasks, and AI "agents" that watch for problems and propose actions.
- **The public jobs site** (`/`, `/jobs`): where anyone on the internet can read open roles, create a candidate account, apply with a résumé, and take a short **AI interview by voice or text**. A person, never the AI, makes every hiring decision.

Built with Next.js 16 (App Router), React 19, Prisma 7 on PostgreSQL, Tailwind 4, and an optional Tauri desktop shell.

**Demo mode:** `DEMO_SITE=1` enables one-click sample accounts and a demo banner. Use `/jobs` to browse the sample roles and `/jobs/sign-in` to enter as the sample candidate. The Vercel configuration schedules the demo reset daily at 02:30 UTC; the reset endpoint requires `CRON_SECRET` and wipes the configured demo database.

---

## 1. Who uses it

| Role | Signs in at | Can do |
| --- | --- | --- |
| **Super Admin** | `/super-admin` (or `/work`) | Everything an Admin can, plus company settings: logo, website switch, AI connection, database, mail server, FTP, access, data export. |
| **Admin** (HR) | `/admin` | People, departments, attendance, leave decisions, hiring (jobs, applications, interviews, offers), exit cases, agents, reports, announcements. |
| **Employee** | `/employee` | Own portal: check in/out, leave requests, tasks, assigned interviews, mail, files. |
| **Candidate** (outsider) | `/jobs/sign-in` | Browse jobs, apply, take the AI interview, see own applications. Separate accounts from staff. Never sees the office. |

Roles are defined in `src/lib/roles.ts`; which menu item each role sees is `NAV_ACCESS` in the same file.

## 2. One address, two doors (site modes)

Set by environment variable (see section 9):

| Mode | How | Result |
| --- | --- | --- |
| **Paths** (recommended, one address) | `NEXT_PUBLIC_SITE_MODE=paths` | `/` is the public jobs site. `/work` is the office sign-in. `/work/<page>` is an alias of `/<page>` (for example `/work/setup`). |
| **Two hosts** | `WORK_HOST=work.company.com` and `PUBLIC_HOST=company.com` | Staff on the work host, everyone else on the public host (which only serves `/jobs`). |
| **Single** (default) | neither set | One site; `/` is the office sign-in. |
| **Public demo** | `DEMO_SITE=1` | The whole deployment is the seeded sample company, with one-click demo logins, locked outbound settings, a banner, and a daily reset. |

Routing lives in `src/proxy.ts` and `src/lib/site-hosts.ts`. The public site can be switched off by a Super Admin (Settings → Website); until the office is set up or the switch is off, visitors see "This website is not available yet" instead of the setup screen.

---

## 3. Run it locally

```bash
npm install
cp .env.example .env          # then edit: database + secrets
set -a; . ./.env; set +a      # lets Prisma's CLI see the settings
npx prisma migrate deploy     # needs a PostgreSQL database that already exists
npm run dev                   # http://127.0.0.1:3000, opens company setup on a new database
```

Minimum `.env` (generate each secret with `openssl rand -hex 32`):

```
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/orqestra
AUTH_SECRET=<at least 32 random characters>
CRON_SECRET=<at least 24 random characters>
APP_URL=http://localhost:3000
AI_PROVIDER=mock
```

To try the jobs site on the same address, add `NEXT_PUBLIC_SITE_MODE=paths`. To see the public demo locally, set `DEMO_SITE=1` and fill an empty database once with `npx tsx --require ./scripts/server-only-stub.cjs scripts/seed-demo-site.ts`. A single-operator demo workspace is also available with `DEMO_ENABLED=1` and `npm run demo:setup` (development only).

All environment variables, with defaults, are in [docs/deploy.md](docs/deploy.md#environment-variables).

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on 127.0.0.1:3000 (Turbopack). |
| `npm run build` / `npm start` | Production build and server. |
| `npm run lint`, `npm run typecheck` | ESLint; route-type generation plus TypeScript. |
| `npm test` | Unit tests (Vitest). No database needed. |
| `npm run e2e` | Browser tests on a throwaway database. Needs PostgreSQL and Playwright's Chromium (`npx playwright install chromium`). |
| `npx tsx scripts/verify-day2.ts` | Runs data-rights and CSV import integration tests on three freshly migrated disposable databases. Requires permission to create and drop databases. |
| `npm run demo:setup` | Local single-operator demo database (guarded; needs `DEMO_ENABLED=1`). |
| `npm run seed:demo` | Wipes and seeds the configured database. Disposable databases only. |
| `npm run mail:outbox` | Prints locally stored outbox messages. Without SMTP, only messages explicitly marked for outbox storage are saved; they are not emailed. |
| `npm run reset-password` | Resets a person's password from the terminal. |
| `npm run tauri:dev` / `tauri:build` | Desktop shell (needs Rust). It loads the web app by URL. |
| `npm run vercel-build` | What Vercel runs: migrate, seed demo data if `DEMO_SITE=1`, build. |

---

## 4. Pages: what each URL is

### Public (no sign-in)

| URL | What it is |
| --- | --- |
| `/` (paths mode) or `/jobs` | Landing page: search, how hiring works, open-role list with filters, about, sign-up call to action. |
| `/jobs/<jobId>` | One role: description, requirements, apply panel. |
| `/jobs/sign-up`, `/jobs/sign-in`, `/jobs/verify`, `/jobs/forgot` | Candidate account: create, sign in, confirm email / set password, reset password. |
| `/jobs/me` | The candidate's applications and their status. |
| `/jobs/me/interview/<applicationId>` | **The AI interview room.** One question at a time, answer by voice or text. |
| `/jobs/closed` | "Not available yet" page (site switched off or office not set up). |
| `/careers`, `/careers/<jobId>` | The older, account-free application form. Same intake rules as `/jobs`. |
| `/portal/<token>` | A candidate's private status page, reached through an emailed link. Includes "request a copy of my data". |
| `/docs`, `/docs/model-card`, `/docs/compliance` | Public documentation, including how the AI screening is built and its limits. |

### Office sign-in

`/work` (role chooser), `/super-admin`, `/admin`, `/employee` (role sign-in), `/forgot-password`, `/set-password`, `/setup` (first-run company setup; on a public server it needs `SETUP_KEY`), `/dev-login` (development only, hidden in production).

### Office (signed in)

| Area | URLs | Who |
| --- | --- | --- |
| Overview | `/dashboard` | Admin, Super Admin |
| People | `/employees`, `/employees/new`, `/employees/<id>`, `/departments` | Admin+ |
| Time | `/attendance`, `/leave`, `/leave/team` | Own for Employee; team views for Admin+ |
| Employee portal | `/portal` (home), `/portal/attendance`, `/portal/leave`, `/portal/tasks`, `/portal/interviews` | Employee |
| Hiring | `/hiring` (jobs), `/hiring/jobs/new`, `/hiring/jobs/<id>`, `/hiring/applications/<id>`, `/pipeline` | Admin+ |
| Exit handover | `/exit`, `/exit/new`, `/exit/<id>` | Admin+ |
| Tasks | `/tasks`, `/tasks/new`, `/tasks/<id>` | All signed-in |
| Mail | `/inbox`, `/inbox/compose` (internal mail between people; agent proposals are under `/inbox/proposals`) | All signed-in |
| Files | `/files` (share a file with colleagues; stored on the FTP server or the database) | All signed-in |
| Announcements | `/announcements`, `/announcements/new` | Admin+ to post; all to read |
| Agents | `/agents`, `/agents/studio` (describe an agent in plain words), `/agents/import`, `/agents/integrations` (API keys, webhooks), `/agents/review/<versionId>` | Admin+ |
| Reports | `/reports`, `/reports/impact` | Admin+ |
| Audit | `/audit`, `/logbook`, `/logbook/accounts`, `/logbook/system` | Super Admin |
| Settings | `/settings` with tabs **General, Company, AI, Database, Mail server, FTP, Website, Access**; `/settings/data` (data rights); `/settings/database` (employee import / CSV) | General: Admin and Super Admin; the other tabs: Super Admin only |
| Preferences | `/preferences` (language and personal preferences) | All signed-in |

---

## 5. HTTP endpoints: what each one does

Server Actions (form buttons) are not listed; these are the real HTTP routes in `src/app/**/route.ts`.

### Health and public intake

| Method and path | Who can call | What it does |
| --- | --- | --- |
| `GET /api/health` | Anyone | Liveness/readiness. Returns `{status, database, ai}`; HTTP 503 when the database is down. Names the AI provider but never calls it. |
| `POST /api/jobs/apply` | Signed-in **candidate** | Applies to a job. Multipart form: `jobId`, `phone`, `note`, `resume` (PDF/DOCX up to 5 MB), `consent`. Name and email come from the account. Rate-limited (429 with `Retry-After`). 503 when the site is off. |
| `POST /api/careers/apply` | Anyone | The account-free application form for `/careers`. Multipart; consent is required; same checks and rate limit. |
| `POST /api/applications` | Admin, Super Admin | The staff form for adding an application by hand. Multipart (the file limit is above the Server Action limit, so this is a route). |
| `GET /portal/<token>/data` | Holder of the emailed link | A JSON copy of everything held about that one application ("request my data"). |

### Hiring evidence and data rights

| Method and path | Who | What it does |
| --- | --- | --- |
| `POST /api/evaluations` | Admin, Super Admin | Body `{applicationId}`. Runs the evidence-checked review. Replies 201 with `{evaluationId}`. There is no score field anywhere in the reply. |
| `GET /api/evaluations?applicationId=` | Admin, Super Admin | Returns the latest review for an application, or 404. |
| `GET /api/data/export?applicationId=` or `?candidateId=` | Admin, Super Admin | Downloads everything held about a candidate as JSON (GDPR-style access). |
| `GET /api/rights?applicationId=` | Admin, Super Admin | Same bundle, same handler as above (older name). |
| `GET /api/interviews/<id>/ics` | The interview's interviewers, Admin+ | A calendar file (.ics) for one interview. |

### People, files and branding

| Method and path | Who | What it does |
| --- | --- | --- |
| `GET /api/employees/<id>/photo` | Any signed-in person | An employee's profile photo. 404 for signed-out visitors. |
| `GET /api/export/employees` | Super Admin | All employees as CSV. Recorded in the audit log. |
| `GET /api/branding/logo` | Public (the jobs site shows it) | The company logo. 404 if none is set. |
| `POST /api/share` | Signed-in | Upload a file to share. Multipart: `file`, one `to` per recipient, optional `note`. |
| `GET /api/share/<id>` | Sender and recipients only | Download a shared file. 404 for anyone else. |
| `GET /reports/impact/export` | Admin, Super Admin | The impact report as a download. |
| `GET /api/ics/<token>` | Holder of the token | A person's personal calendar feed (leave, interviews) for Google/Apple Calendar. Rate-limited. 404 on an unknown token. |

### Sign-in with a company account (optional single sign-on)

| Method and path | What it does |
| --- | --- |
| `GET /api/auth/oidc/start?role=` | Begins OpenID Connect sign-in with the provider set in `OIDC_*`. Sets a short-lived signed cookie, redirects to the provider. |
| `GET /api/auth/oidc/callback` | The provider returns here. Verifies the response and signs the person in, only if they already have an account. |

### Public demo only

| Method and path | What it does |
| --- | --- |
| `GET /api/demo/enter?as=SUPER_ADMIN\|ADMIN\|EMPLOYEE\|CANDIDATE` | Signs the visitor in as that sample person (no password) and redirects to their home. `/work` and the candidate "Login" use it, and the demo banner's "View as" links switch role. 404 unless `DEMO_SITE=1`. |

### Scheduled jobs (called by Vercel Cron or any scheduler)

All send `Authorization: Bearer <CRON_SECRET>` (or the header `x-cron-secret`). A wrong or missing secret gets 401.

| Path | Schedule in `vercel.json` | What it does |
| --- | --- | --- |
| `/api/cron/agents` | daily 03:00 | Runs every agent that is due, sends the weekly briefing, then runs retention. (Self-hosted: every 5 minutes is better.) |
| `/api/cron/retention` | not scheduled on Vercel (run by the agents job) | Anonymises candidate data past its retention period. |
| `/api/cron/demo-reset` | daily 02:30 | Only when `DEMO_SITE=1`: wipes everything and reseeds the sample company. Returns 404 on any other deployment. |

### Read-only public API (for other systems)

`GET /api/v1/<resource>` returns JSON for outside tools. Create keys under **Agents → Integrations**, then send `Authorization: Bearer <key>`.

| Resource | Scope the key needs | Returns |
| --- | --- | --- |
| `employees` | `employees:read` | Employee directory |
| `leave` | `leave:read` | Leave requests: status and dates |
| `applications` | `hiring:read` | Applications and pipeline stages |
| `agent-proposals` | `agents:read` | Agent proposals and their decisions |
| `exit-cases` | `exit:read` | Exit cases |
| `events` | `events:read` | The audit event stream |

Paging: `?limit=1..100` (default 50) and `?cursor=<id from the previous reply>`. Errors: 401 no/invalid key, 403 missing scope, 400 bad paging, 404 unknown resource, 503 temporarily unavailable. The machine-readable description is at `GET /api/v1/openapi.json`.

### Reserved

`GET /api/exit` returns 501. It is a placeholder; the exit workspace is built as pages and Server Actions.

---

## 6. The AI interview, step by step

1. A candidate applies on `/jobs/<jobId>`. If the job has "AI interview" on, they are invited.
2. `/jobs/me/interview/<applicationId>`: they pick **Talk it through** (voice) or **Type my answers**.
3. The interviewer asks one question at a time. The questions come from the configured AI (Settings → AI; `mock` by default for demos).
4. **Voice runs on the candidate's own device**, so no audio is ever uploaded:
   - **Piper** (voice `en_US-hfc_female-medium`) reads each question aloud. If Piper cannot run, the browser's own voice is used.
   - **Whisper** (`whisper-base.en`) turns the spoken answer into text, which the candidate can edit before sending.
   - Models are about 150 MB, downloaded once on first use and cached by the browser. Code: `src/lib/voice/` and `src/components/jobs/InterviewRoom.tsx`.
5. Only text is sent to the server (`src/server/hiring/ai-interview.ts`, tables `AiInterview` and `AiInterviewTurn`). The AI never scores or rejects anyone; staff read the answers on the application page.

## 7. Settings (Super Admin)

| Tab | What you set |
| --- | --- |
| General | Work policy (weekend days, working hours), holidays and leave types. Admins can edit this tab too. |
| Company | Name, logo (PNG/JPEG/WebP up to 2 MB, password-confirmed), policies. |
| AI | Provider (mock, HTTP/OpenAI-compatible, Ollama, Anthropic), address, key, model, optional embedding model, with **List models**, **Test model** and **Test embedding** buttons. |
| Database | Check the connection, move the office to another PostgreSQL database. |
| Mail server | SMTP for outgoing mail, with a test button. Without SMTP, messages explicitly configured for outbox storage are saved locally (`npm run mail:outbox`); other messages are not delivered. |
| FTP | The server used by file sharing. Without it, files go in the database or `storage/`. |
| Website | Turn the public jobs site on or off, and edit its headline, intro, about text and contact. |
| Access | A pointer: invite people, change roles and deactivate accounts on the Employees page; see what changed in the audit log. |

In the public demo, AI, Database, Mail server, FTP and Website changes are locked on purpose.

## 8. Code map

```
src/app/            Next.js routes. (auth) sign-in, (app) the office, (public) jobs and careers, api/ HTTP routes
src/components/     UI. jobs/ (public site and interview room), settings/, mail/, files/, agents/ ...
src/lib/            Pure code with unit tests: roles, leave and attendance rules, formatting, site routing,
                    job-text, demo-site, voice/ (browser-only Whisper and Piper workers)
src/server/         Server-only code. hr/ (people, leave, attendance, exit), hiring/ (jobs, applications,
                    interviews, AI interview, offers, evidence), agents/ (agent engine, API keys, webhooks, cron),
                    ai/ (providers: mock, http, ollama, anthropic), org/ (company, website), demo/ (sample data),
                    mailbox.ts, file-share.ts, ftp.ts, blobstore.ts, auth.ts, guard.ts, session.ts, audit.ts
src/proxy.ts        Request routing for the site modes (paths, two hosts)
src/env.ts          Checks environment variables at start-up
prisma/             schema.prisma and migrations/
scripts/            demo-setup, dev-login, seed-demo-site, mail-outbox, reset-password, e2e runner
e2e/, evals/, loadtest/   Browser tests, AI quality evaluations, k6 load test
src-tauri/          Desktop shell
docs/               Deployment, architecture, audits, per-area results
```

**Data model** (`prisma/schema.prisma`), grouped:
- Company and people: `Organisation`, `OrgPolicy`, `Holiday`, `User`, `AuthSession`, `OidcIdentity`, `Department`, `Employee`, `Attendance`, `LeaveType`, `LeaveRequest`, `ExitCase`, `ExitTask`, `WorkTask`, `Announcement`.
- Hiring: `Job`, `Candidate`, `CandidateSession`, `Application`, `Document`, `DocumentChunk`, `ConsentRecord`, `AiEvaluation`, `AiInterview`, `AiInterviewTurn`, `Scorecard`, `Interview`, `Offer`, `OfferApproval`.
- Agents and integrations: `AgentDefinition`, `AgentVersion`, `AgentRun`, `AgentProposal`, `AiCallLog`, `ApiKey`, `WebhookEndpoint`, `WebhookDelivery`.
- Communication and files: `Mail`, `MailRecipient`, `SharedFile`, `SharedFileRecipient`, `StoredBlob` (files and settings when there is no disk, as on Vercel).
- Audit: `Event` (every important action), `LoginToken`.

## 9. Environment variables (the ones that matter)

Full table with defaults: [docs/deploy.md](docs/deploy.md#environment-variables).

| Variable | Needed | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | yes | PostgreSQL connection. |
| `DATABASE_URL_UNPOOLED` | on Vercel/Neon | Direct connection used for migrations during the build. |
| `AUTH_SECRET` | yes | Signs session cookies (32+ characters). |
| `CRON_SECRET` | yes | Protects `/api/cron/*` (24+ characters). |
| `APP_URL` | yes | The public address, used in emails and links. |
| `NEXT_PUBLIC_SITE_MODE` | optional | `paths` for `/` = jobs and `/work` = office. |
| `WORK_HOST`, `PUBLIC_HOST` | optional | Two-host mode. |
| `DEMO_SITE` | optional | `1` makes the deployment the public sample company. Never set on a real company's database: the daily reset wipes it. |
| `SETUP_KEY` | public servers | Required to run first-time setup on a non-local server, so strangers cannot claim Super Admin. |
| `STORAGE_DRIVER` | optional | `local` (disk, default) or `db` (database; required on Vercel). |
| `AI_PROVIDER`, `AI_SERVICE_URL`, `AI_SERVICE_TOKEN`, `AI_MODEL_*` | optional | AI backend. These can also be set in Settings → AI, which wins. |
| `SMTP_URL`, `MAIL_FROM` | optional | Outgoing mail. Can also be set in Settings → Mail server. |
| `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_NAME` | optional | Single sign-on. |

## 10. Deploying

- **Vercel**: `vercel.json` and the `vercel-build` script are ready. Connect a Neon (or any PostgreSQL) database, set the variables above, and deploy. Step by step: [docs/deploy.md](docs/deploy.md#vercel). Limits to know: request bodies over about 4.5 MB fail, the free plan allows daily cron jobs only, and FTP/SMTP servers must be reachable from the internet.
- **Docker**: `docker-compose.yml` runs the app with PostgreSQL. See [docs/deploy.md](docs/deploy.md).
- **Backups**: `deploy/backup.sh`. **A second company** on its own database: `deploy/new-tenant.sh`.
- **Desktop**: `npm run tauri:build` produces a window that loads the deployed web app (set `ORQESTRA_URL`).

## 11. More documentation

| File | What is in it |
| --- | --- |
| `docs/deploy.md` | Deployment, every environment variable, Vercel, demo mode. |
| `docs/access-architecture.md` | The three roles mapped to routes and server modules. |
| `docs/scale.md`, `loadtest/` | Load testing. |
| `docs/results/` | Per-area notes and the requirements each covers. |
| `PRD.md`, `design.md`, `Orqestra Build-From-Scratch Plan.pdf` | Product requirements, design system, original plan. |
| `evals/README.md` | How AI quality and bias are tested. |

## 12. Known differences from the plan

- Sessions use the app's own signed cookie, not Auth.js; OIDC is implemented directly.
- `npm run seed` adds nothing to a real database. `npm run seed:demo` wipes tables and is for disposable databases only.
- Real AI providers (HTTP, Anthropic, Ollama) were tested against a fake endpoint and a local Ollama; hosted CI has not been run.
- In the public demo the AI is the built-in deterministic mock, so interview questions are scripted rather than generated.
