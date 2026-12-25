# Deploy

One page. Owner: Person C. **Clean-machine test: not done yet.** Someone who did not write this page follows it on a clean machine and records the time below (FR-M12-05).

## Run with Docker

Needs Docker with Compose v2 and `openssl`.

```bash
git clone <repository> orqestra && cd orqestra
printf 'AUTH_SECRET=%s\nCRON_SECRET=%s\nPOSTGRES_PASSWORD=%s\nSETUP_KEY=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" > .env
docker compose up -d --build                          # db, migrate (runs once), app, scheduler
docker compose run --rm app npx tsx prisma/seed.ts    # optional: base data
```

Open http://localhost:3000 and finish the setup screens, using the `SETUP_KEY` from `.env` when prompted. Check the stack with `docker compose ps`: `migrate` shows *exited (0)*, and the others show *running*. `curl localhost:3000/api/health` reports the database and AI status.

What runs:
- **`db`** runs PostgreSQL 18, with its data in the `dbdata` volume.
- **`migrate`** applies migrations once, and the app waits for it.
- **`app`** is the web app, with uploads in the `storage` volume.
- **`scheduler`** calls `/api/cron/agents` every 5 minutes with `CRON_SECRET`. That route runs due agents, the weekly briefing check and the retention job.

Email goes out through Brevo's API (see "Email" below). Compose passes `BREVO_API_KEY`, `MAIL_FROM`, and the four `OIDC_*` settings to the app when supplied. OIDC requires a provider address reachable by both the user's browser and the app container.

The image runs `next start` as a non-root user. `next.config.ts` has no `output: "standalone"` yet, so the image is larger than it needs to be.

## Back up and restore

```bash
deploy/backup.sh /var/backups/orqestra       # gzip'd pg_dump, keeps 14 days (KEEP_DAYS)
# nightly: 30 2 * * * cd /opt/orqestra && deploy/backup.sh /var/backups/orqestra
gunzip -c /var/backups/orqestra/orqestra-<stamp>.sql.gz | docker compose exec -T db psql -U orqestra -d orqestra
```

The backup script requires Bash, fails if `pg_dump` or compression fails, and removes a partial output file on exit. The dump uses `--clean --if-exists`, so it restores over an existing database; restore only to the intended database.

The restore line was tested on 11 Dec 2026 with PostgreSQL 16 outside Docker. On 24 Dec, `deploy/backup.sh` and a Compose restore were also exercised on a disposable PostgreSQL 18 stack: a synthetic record and all 24 migration records appeared in a separate restored database. This does not replace a restore drill on the actual deploy machine or a backup of the storage volume.

Uploaded files are not in the dump. Back up the `storage` volume with your usual volume backup.

## A stack per customer

For a guided setup, run:

```bash
./deploy/setup-company.sh
```

Enter a short company name, a local port, and either a public HTTPS origin such as `https://hr.example.com` or leave the address blank for a localhost-only demonstration. The helper can prepare the files or start the Docker stack. It creates a separate database and storage volume for each company and generates a private `SETUP_KEY` in that company's `.env` file. Open the printed `/setup` address and use that key to claim the company setup. Keep the `.env` file private.

After signing in as Super Admin, open **Settings → Website → Candidate portal address**. The address can be changed there, and the displayed `/jobs` link is the one to share. A blank address restores the server's `APP_URL` or configured public host. Candidate sign-up, interview, application, offer and interview-slot links use this address. A local address such as `http://localhost:3001` is useful for a demo on the server itself; it is not reachable from another person's device.

For a public site, arrange a domain, DNS pointing to the server and an HTTPS reverse proxy. Supplying a public address does not create any of those services. The helper writes a sample `Caddyfile` in the company directory for Caddy running on the same host; the app port is bound to loopback in this mode. Install and configure the proxy and ensure the domain is reachable before sharing links. If using the optional two-host routing, the address saved in settings must match `PUBLIC_HOST`. Configure and test email delivery separately.

The non-interactive equivalent is:

```bash
deploy/new-tenant.sh acme 3001 --public-url https://hr.example.com --start
# Local-only: deploy/new-tenant.sh acme 3001 --start
```

Each tenant has its own compose project, database volume and storage volume. `tenants/` is git-ignored because it holds secrets. This is an operator-run self-hosting helper, not automatic public-domain provisioning or multi-company signup on one app instance.

## Vercel

`vercel.json` and the `vercel-build` script are ready: the build installs, generates the Prisma client, applies migrations (`DATABASE_URL_UNPOOLED` if set, else `DATABASE_URL`) and builds. Vercel has no writable disk, so set `STORAGE_DRIVER=db`: uploaded files (résumés, logo, photos) and the settings saved in the app (AI, mail, FTP, the mail outbox) are then kept in the database.

Project environment variables:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | A hosted PostgreSQL, for example Neon from the Vercel Storage tab (it adds `DATABASE_URL` for you). |
| `AUTH_SECRET`, `CRON_SECRET` | Long random strings (`openssl rand -hex 32`). |
| `APP_URL` | The deployment's address, for example `https://orqestra.vercel.app`. |
| `STORAGE_DRIVER` | `db` |
| `NEXT_PUBLIC_SITE_MODE` (or `SITE_MODE`) | `paths` (`/` is the public jobs site, `/work` is the office). A demo (`DEMO_SITE=1`) turns it on by itself. |
| `DEMO_SITE` | Set to `1` only for a public product demo (see below). |
| `SETUP_KEY` | A secret only the Super Admin knows. First-run setup at `/work/setup` asks for it, so a stranger cannot claim a public server. On Vercel setup stays locked until this is set. |

**Public demo (`DEMO_SITE=1`)**: makes the whole deployment the sample company "Brightwave Studio" for showing the product. The build fills an empty database with sample data; the login page offers one-click Super Admin, HR Admin and Employee entrances, and the jobs site offers a ready-made candidate (sign-up shows its confirmation link on the page since there is no inbox). Visitors can change sample data, but anything that reaches other servers (AI, mail, FTP, database, import) is locked, a banner says it is a demo, and a daily cron (`/api/cron/demo-reset`) wipes and reseeds everything. Do not set this on a real company's database: the reset deletes all of it.

### Email

There is no SMTP. Orqestra sends email through the [Brevo](https://www.brevo.com) transactional API (free plan: 300 emails a day), which also works on Vercel.

1. In Brevo, add and verify a sender (Senders, domains & dedicated IPs → Senders). If you use an API key with an IP allow-list, allow your server's address.
2. Create an API key (your name → SMTP & API → API keys).
3. Set `BREVO_API_KEY` and `MAIL_FROM="Orqestra <hr@yourcompany.com>"`, or save both in Settings → Email and press **Test connection**, then **Send test message to me**.

Without a key, no email is sent. Messages that carry a sign-in link (invites, password resets, candidate confirmation) are kept in a local outbox instead (`npm run mail:outbox`, or the list under Settings → Email), so a single computer still works. In the public demo (`DEMO_SITE=1`) nothing is ever sent: every message goes to the **Demo mailbox** under Settings → Email, with its links ready to click.

Limits on Vercel: request bodies are at most 4.5 MB (large résumés and shared files fail), the daily cron schedule in `vercel.json` is the most the free plan allows, and outgoing FTP/SMTP needs a server reachable from the internet.

## Without Docker

Use a managed PostgreSQL and a Node 24 host. Set the variables below, then run `npm ci && npx prisma migrate deploy && npm run build && npm start`. Schedule `curl -H "Authorization: Bearer $CRON_SECRET" $APP_URL/api/cron/agents` every 5 minutes with the host's scheduler. For data that must stay in Bangladesh, use Docker on a local host. The documented load result used Node 24; Node 22 missed the latency targets in the same local setup.

### Exit retention migration

Before deploying migration `20261215030000_exit_retention_anchor`, stop scheduled/manual retention and pause exit-case writes. Apply the migration and deploy the updated app to every instance before resuming either operation; older app versions use the unsafe last-working-day rule. New closures record their actual closure time. Existing closed cases receive a separate migration-time retention anchor, not a claimed historical closure time, and are kept for at least the full retention period from migration. Closed cases with neither timestamp are retained until explicitly reviewed. Audit events are not deleted. Rolling back to old application code makes retention unsafe; keep it disabled until a safe version is restored.

### Candidate data-rights migration

Before deploying `20261215040000_pending_file_deletion`, pause scheduled and manual retention, consent withdrawals, and manual candidate anonymisation. Apply the migration and deploy the updated app to every instance before resuming: older code ignores the seven-day withdrawal grace period and cannot retry queued file deletions. Resume the scheduler so pending deletions are retried. Rolling back to older application code requires pausing these operations again; do not drop the pending-deletion table while it contains work. File keys already lost by earlier failed deletions cannot be reconstructed by this migration and require separate investigation.

## Clean-machine test (FR-M12-05)

| Date | Person (did not write this page) | Machine | Time from clone to sign-in | Problems found |
| --- | --- | --- | --- | --- |
| not done yet | | | | |

An isolated Docker Compose rehearsal on 15 Dec 2026 exercised startup, migration, health, cron, local storage persistence, MailHog delivery, and a backup restored into a separate disposable database. It used the existing development machine and a test OIDC provider, so it is not the independent clean-machine trial above or validation of a commercial identity provider. The outbound webhook receiver test used an injected loopback transport; public HTTPS delivery remains unverified. See `docs/implementation-progress.md` for results and limits.

Another isolated Compose rehearsal on 24 Dec 2026 built and started the current stack on the development machine, verified health and migration, checked an authenticated cron request from the scheduler container, exercised the local outbox across an app restart, and restored a backup into a separate database. The current mail implementation uses the Brevo API or local outbox; it does not deliver through MailHog. Neither a real mail provider nor an independent clean-machine deployment was tested. The setup required repairing the Compose file, passing `SETUP_KEY` into the app, and including CLI scripts in the runtime image.

## Environment variables

| Variable | Required | Default | What it does |
| --- | --- | --- | --- |
| `DATABASE_URL` | yes | none | PostgreSQL connection string. Compose sets it for the bundled database. |
| `AUTH_SECRET` | no | made on first start | Signs session cookies and is the key that seals the saved AI, FTP and email secrets, so changing it means entering those again. At least 32 random characters. Left empty, Orqestra makes one and keeps it in `storage/.secrets.json` (owner-only). Set it yourself on Vercel or with `STORAGE_DRIVER=db`, where the disk does not last. |
| `CRON_SECRET` | no | made on first start | Shared secret for scheduled calls to `/api/cron/*`, at least 24 random characters. Same rule as `AUTH_SECRET`. |
| `APP_URL` | yes | `http://localhost:3000` in Compose | Public address of the app, used in links and emails. |
| `WORK_HOST` | no | none | Where staff (Super Admin, Admin, Employee) work, for example `work.company.com` (add `:port` locally). Set it together with `PUBLIC_HOST`; set `APP_URL` to this address so invite and reset links point here. |
| `PUBLIC_HOST` | no | none | Where everyone else goes, for example `company.com`. It serves only `/jobs` (browse, sign up, apply), `/interview` (the full-screen AI interview) and candidate links; its home page opens `/jobs`, and any staff address is sent to `WORK_HOST`. Point both names at the same server. Locally use `work.localhost:3000` and `site.localhost:3000` (a bare `localhost` confuses Next's dev redirects). |
| `NEXT_PUBLIC_SITE_MODE` | no | none | Set to `paths` for one address with two doors: `/` is the public jobs portal and `/work` is the office sign-in (`/work/<page>` also works). Staff pages keep their paths (`/dashboard`, `/hiring`); signed-out staff are sent to `/work`. Ignored when `WORK_HOST` and `PUBLIC_HOST` are set. Needs a rebuild or dev-server restart, because it is read at build time. |
| `SETUP_KEY` | production servers | none | First-time setup on any production server (Vercel, Docker, a VPS) stays locked until this is set, so the first stranger to find the server cannot claim it. Not needed when setup runs on your own computer. |
| `STORAGE_DRIVER` | no | `local` | `local` keeps files on disk; `db` keeps files and settings in the database (required on Vercel). |
| `DEMO_SITE` | no | off | `1` turns the deployment into the public sample company with one-click logins and a daily reset. Never set it on a real company's database. |
| `DATABASE_URL_UNPOOLED` | Vercel + Neon | none | Direct (not pooled) connection used for migrations during the build. |
| `TRUSTED_PROXY_HOPS` | no | `1` | How many proxies you run in front of the app. The client address for rate limits is taken that many entries from the end of `x-forwarded-for`; on Vercel the platform header is used. |
| `ORQESTRA_MODE` | no | automatic | Desktop launcher only: `prod` or `dev` overrides the automatic choice. |
| `AI_PROVIDER` | no | `mock` | `mock`, `http`, `anthropic` or `ollama`. `mock` needs no network. |
| `AI_SERVICE_URL` | with `http` | none | Address of the AI service. Leave unset, not empty, when unused. |
| `AI_SERVICE_TOKEN` | with `anthropic` | none | Anthropic API key; optional bearer token for HTTP or Ollama services. |
| `AI_TIMEOUT_MS` | no | `20000` (`60000` for Ollama agent compilation and evidence checks) | Time allowed for one AI attempt. An explicit setting, including a saved AI settings timeout, overrides the default. |
| `AI_MODEL_COMPILE` | no | provider default | Model used to compile agent descriptions. |
| `AI_MODEL_EVALUATE` | no | provider default | Model used for evidence-checked review. |
| `AI_MODEL_CRITERIA` | no | provider default | Model used to draft job criteria. |
| `BREVO_API_KEY` | no | none | API key from Brevo (SMTP & API → API keys). With a verified sender in `MAIL_FROM`, Orqestra sends real email. Unset means nothing is emailed; sign-in links are kept in the local outbox. Can also be saved in Settings → Email. |
| `OIDC_ISSUER` | no | none | Issuer URL of an OpenID Connect provider. With the next two, the sign-in page shows a single sign-on button. People must already have an account; the provider never creates one. |
| `OIDC_CLIENT_ID` | no | none | Client ID registered with the provider. The redirect address is `APP_URL/api/auth/oidc/callback`. |
| `OIDC_CLIENT_SECRET` | no | none | Client secret for the provider. |
| `OIDC_NAME` | no | `Single sign-on` | Label on the sign-in button. |

### Session security migration

Before deploying the revocable-session migration, pause sign-ins and drain every old application instance. Apply database migrations, deploy the new application to all instances, and then restore traffic. The new v3 cookie deliberately does not accept v2 sessions, so everyone must sign in again. Avoid a mixed deployment: an old instance can still accept an old cookie while it remains valid. If rolling back to old application code, rotate `AUTH_SECRET` before restoring old instances so previously issued v2 cookies cannot become valid again; this also signs out all current users. Keep the new database tables during rollback and follow the normal backup procedure.

OIDC providers and discovered endpoints must use HTTPS in production. A provider's verified email automatically links its issuer and subject to an existing active account on first sign-in; subsequent sign-ins must match that identity and email. Use only providers trusted to verify company email addresses.
| `STORAGE_DIR` | no | `./storage` | Upload and local configuration directory; Compose sets `/data/storage`. |
| `MAIL_FROM` | no | `Orqestra <no-reply@orqestra.local>` | Sender for outgoing mail, as `Name <address>`. With Brevo the address must be a verified sender. |
| `AI_MAX_TOKENS` | no | `4096` | Positive integer output limit for Anthropic. |
| `DEMO_ENABLED` | no | disabled | Set `1` only for a single-operator local development demo. Production always disables switching. |
| `DEMO_DATABASE_URL` | no | derived from the configured office database | Separate local demo database connection; use the exact same loopback hostname and port, a distinct database name, and no URL parameters. |
| `AGENT_STAGE_AGE_DAYS` | no | built-in rules | Overrides agent stage-age rules. |
| `POSTGRES_PASSWORD` | Compose | development fallback | Password for the bundled PostgreSQL service; generate a unique value for deployment. |

The template is for local Node setup; Compose constructs its own `DATABASE_URL`. Compose only passes the optional variables listed in its `app.environment` section into the container. Test-only controls include `TEST_DATABASE_URL`, `AGENT_TEST_DATABASE_URL`, `E2E_*` and `PW_CHROMIUM_PATH`; use disposable databases for tests. `ORQESTRA_LOCAL_SETUP`, `ORQESTRA_DEV_LOGIN`, and `NEXT_DIST_DIR` are development controls, not production configuration.

CI fails when a variable in `.env.example` is missing from this table.

## Known limits

- The per-IP limit on applications (5 per hour) is held in memory, per server process. With more than one app instance each keeps its own count. The public careers form has its own counter, separate from the admin form.
- Resume files are stored on local disk. Use one app instance, or a shared volume, until the S3 driver exists.

## Before the careers page is public (M13)

The careers pages (`/careers`, `/careers/<job>`) and the form behind them (`POST /api/careers/apply`) need no sign-in. Check these before you link to them:

1. **Real company only:** shared and production servers always use the real company. Do not expose a development server with `DEMO_ENABLED=1`; its workspace selection is shared by all sessions. Loopback does not isolate local users or forwarded connections.
2. **Client address:** the reverse proxy passes the visitor's address in `X-Forwarded-For`. Without it every visitor shares one count of 5 per hour.
3. **One instance:** the per-IP limit is in memory (see Known limits). With more than one instance, a visitor gets 5 per hour on each.
4. **Honeypot:** the hidden `website` field is in the form. A filled-in value is refused with a plain message.
5. **Only OPEN jobs** are listed or accept applications. Drafts and closed jobs read "This role is not open".

## Sign-in throttle

Five failed sign-ins per email and per IP address inside 15 minutes lock further attempts for the rest of the window (FR-M1-05). The counter lives in memory in the app process, which is enough for one deployment. If you run more than one instance, each keeps its own count, so a person could try five times on each. Behind a reverse proxy, pass the client address in `X-Forwarded-For`; without it only the per-email limit applies.

### Interview handoff migration

Apply `20261215060000_interview_handoff` before starting code that uses interview handoffs. Existing interviews retain their content and have no inferred meeting details, request ID or delivery status. Pause application writes during deployment if old and new instances cannot be upgraded together. Keep the additive columns during rollback. Older code does not clear the new meeting-details field during anonymization; before rolling back, disable retention/anonymization until compatible cleanup is in place. No migration backfill contacts candidates or sends email.
