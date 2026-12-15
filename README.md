# Orqestra

An HR and hiring workspace for small firms: people, attendance, leave, exit handover, hiring with evidence-based screening, and agents that watch for problems. A Next.js web app with a Tauri desktop shell.

Source documents: `Orqestra Build-From-Scratch Plan.pdf`, `PRD.md`, `design.md`, `task_distribution and phase.md`.

## Run it

```bash
npm install
cp .env.example .env          # configure your database and generate unique secrets
set -a; . ./.env; set +a     # export settings for Prisma's standalone CLI
npx prisma migrate deploy     # needs a PostgreSQL database
npm run dev                   # http://localhost:3000, opens the welcome and company setup
```
Create a PostgreSQL database first. Replace the placeholders in `.env` and generate
`AUTH_SECRET` and `CRON_SECRET` independently with `openssl rand -hex 32`.
Keep `.env` private. See [deployment configuration](docs/deploy.md#environment-variables)
for optional settings and production guidance. The shell export above assumes `.env`
contains shell-compatible assignments; quote or escape special characters as needed.

On a new database the first screen is company setup. A single operator can optionally explore the local demo: set `DEMO_ENABLED=1` in `.env`, run `npm run demo:setup`, and start `npm run dev`. Setup creates and overwrites a separate demo database; it requires both databases on the same local PostgreSQL server with distinct identities and no connection URL parameters. Use only a database intended for demo data.

Demo switching is process-wide and is available only in development. Use it with one operator on the local machine; loopback binding does not prevent access from other local browsers or a forwarded proxy. Never expose an opted-in development server as a shared service. Production and Docker Compose always use the real workspace, including packaged production builds.

```bash
npm run lint
npm run typecheck             # regenerate route types, then check TypeScript
npm test                      # unit tests, no database needed
npm run e2e                   # browser tests on a throwaway database: roles, leave privacy, accessibility
npm run build
npm run typecheck             # check again after the production build
```

`npm run typecheck` runs `next typegen` before TypeScript so removed routes do not leave stale generated checks. It uses the configured Next.js output directory and updates the ignored `next-env.d.ts`. When no development server is running, Next.js also removes stale development route types; when a server is active it retains those types for that server. If they are stale, stop the development server and rerun the check. Run the build and typecheck in the same configured output directory, and do not commit generated `.next` files.

`npm run e2e` needs PostgreSQL (from `DATABASE_URL`) and a Chromium for Playwright (`npx playwright install chromium`; set `PW_CHROMIUM_PATH` to use a browser you already have). It creates its own database, starts the app on it, and removes both afterwards.

The browser workflow runs Vitest browser specs followed by Agent Studio under Playwright Test. Pass a Vitest file argument to `npm run e2e -- <file>` to run only that selection; Agent Studio then does not run. `E2E_EMPTY=1 npm run e2e` exercises first-company setup instead of the seeded-company and Agent Studio cases. Browser specs skip without their app URL; Agent Studio also requires its test database URL. Database integration tests skip without `TEST_DATABASE_URL` or `AGENT_TEST_DATABASE_URL`; point these only at migrated disposable databases. The harness requires permission to create and drop databases and loopback ports, and leaves per-run ignored build output and diagnostic logs for inspection.

For the approved showcase, set `AI_PROVIDER=mock` explicitly before starting the app. Agent Studio then labels its deterministic mock; where present, the stored hiring evidence example is labelled as a fixture. This is a demonstration of the workflow, not a measurement of real-model accuracy or fairness. If a real provider is unavailable, switch to mock explicitly and restart the app; there is no automatic failover. See [AI evaluation and rehearsal](docs/results/ai-showcase.md) for results and limits.

## Desktop app (Tauri)

The desktop window loads the Next.js app by URL (design.md 9.3, option A).

```bash
npm run tauri:dev             # starts the web app if needed, opens the window
ORQESTRA_URL=https://your-deployment npm run tauri:dev
npm run tauri:build           # packaged app
```

Requires the Rust toolchain (rustup).

## What is built

| Area | Where | Notes |
|---|---|---|
| Company setup, sign-in, invites, roles, settings, audit log | `src/app/setup`, `src/server/auth*`, `src/lib/roles.ts` | Signed-cookie sessions, 12 hours. Five failed sign-ins per email and per IP lock for 15 minutes (in memory, see `docs/deploy.md`). |
| Employees, attendance, leave, exit workspace | `src/server/hr`, `src/lib/hr-policy.ts`, `src/lib/leave-rules.ts` | Rules are pure functions with unit tests; Friday and Saturday are the default weekend. |
| Data rights (export, anonymise, retention) | `src/server/rights.ts` | Admin page at Settings, Data rights. |
| Single sign-on (OpenID Connect) and calendar feed | `src/server/oidc*.ts`, `src/server/ics-feed.ts` | SSO is off until `OIDC_*` is set; people must already have an account. |
| Bangla and English | `src/lib/i18n.ts`, `src/messages` | Attendance, leave and exit are translated. Needs review by a native speaker. |
| AI layer and agent compiler | `src/server/ai`, `src/server/agents` | Mock provider by default; no screen uses the compiler yet. |
| Jobs and applications | `src/server/hiring`, `src/app/(app)/hiring` | Consent is required; PDF and DOCX résumés are read and chunked. |

Per-area notes and the requirement rows each one covers are in `docs/results/`:
`a-exit.md`, `a-data-rights.md`, `a-oidc.md`, `a-bangla.md`, `b-phase1.md`, `c-phase1.md`.

## Known differences from the plan

- Sessions use the app's own signed cookie, not Auth.js; OIDC is implemented directly, so the Auth.js adapter tables were not added.
- `npm run seed` adds nothing to a real database. The lower-level `npm run seed:demo` wipes tables in the configured database and is only for disposable test databases; use `npm run demo:setup` for the guarded local demo.
- Real AI providers (HTTP, Anthropic, Ollama) were only tested against a fake endpoint.
- The Docker Compose stack has been exercised with disposable services; hosted CI has not been run.

## Layout

The [three-role access architecture](docs/access-architecture.md) maps the target Employee portal, HR workspace and Super Admin controls to routes and server modules. It also documents the migration from the current role model. See `task_distribution and phase.md` section 3 for who owns each folder. Design tokens (aqua blue palette) are in `src/app/globals.css` and `design.md`.
