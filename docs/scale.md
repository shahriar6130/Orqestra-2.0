# Scale and load test (FR-M12-06, NFR-23)

Owner: Person C. Scripts: `loadtest/checkin.js` (k6), `loadtest/prepare.ts` and `loadtest/fixtures.ts`.

## How to run it

Use a **new, empty, local disposable** PostgreSQL database ending in `_loadtest`, with synthetic secrets and data. Never use a production or real employee database: preparation changes policy, deletes holidays and clears attendance. Export `DATABASE_URL`, `AUTH_SECRET` and `CRON_SECRET` for that environment. Start a production-build app with those same values and `DEMO_ENABLED=0`; give the app one CPU and 2 GB when testing the reference limit. Then, from the repository root:

```bash
npx prisma migrate deploy
npm run build
npx tsx --require ./scripts/server-only-stub.cjs loadtest/fixtures.ts init
npx tsx --require ./scripts/server-only-stub.cjs loadtest/prepare.ts --users 300
npx tsx --require ./scripts/server-only-stub.cjs loadtest/fixtures.ts agents
k6 run loadtest/checkin.js
```

Set `BASE_URL` if the app is not at `http://localhost:3000`; the k6 process must inherit the disposable app's `CRON_SECRET`. Ensure the build manifest used by `prepare.ts` is the one used by the running app; pass `--dist` if it is not `.next`. The fixture script refuses non-local databases, non-`_loadtest` names and nonempty initial databases. Use a fresh database for each full run; agents run once per day and proposals are deduplicated. The session file contains authentication credentials: keep it private and discard it with the disposable environment.

`prepare.ts` does four things to the disposable database:
- tops it up to 300 employees
- makes every day a work day, so a run on a Friday still measures real check-ins
- clears today's check-ins
- writes a signed session per employee, plus the check-in server-action id from the build, to `loadtest/.sessions.json` (git-ignored)

The fixture script creates 300 pending leave requests, a synthetic manager and 20 due agents. The k6 scheduler check only confirms the cron endpoint reports 20 attempts; inspect `AgentRun` afterward to verify 20 succeeded, their matched and created counts, and each `durationMs` is below 60,000. Also verify 300 distinct attendance rows and review dropped iterations, checks and p95 thresholds. The cron route includes other scheduled work; the scheduler container should not invoke it separately during the test.

```sql
SELECT status, count(*), min(matched), max(matched), sum(created), max("durationMs")
FROM "AgentRun" WHERE "trigger" = 'schedule' AND NOT "dryRun" GROUP BY status;
SELECT count(*) FROM "Attendance" WHERE "checkInAt" IS NOT NULL;
```

## Latest result, 24 Dec 2026 (Node 24; local thresholds passed)

The final Docker image uses Node 24.24.0. The production app was limited to one CPU and 2 GiB; PostgreSQL 18 and k6 ran in separate containers on the same ARM64 development host. The database did not have a separate reference small-instance limit. The workload used synthetic data and the mock AI provider. An earlier CPU profile on Node 22 showed substantial time in asynchronous-context hooks; [Node.js documents a different AsyncLocalStorage implementation in Node 24](https://nodejs.org/en/blog/vulnerability/january-2026-dos-mitigation-async-hooks). The runtime comparison is consistent with that being relevant, but does not isolate it as the sole cause.

| Measure | Final image | Target |
| --- | --- | --- |
| Check-in p95 | 402.88 ms | under 500 ms |
| Browsing p95 | 329.07 ms | under 1.5 s |
| Agents page / employee leave page p95 | 347.95 ms / 318.77 ms | under 1.5 s each |
| HTTP errors | 0 of 14,690 | under 0.5% |
| Agent runs | 20 succeeded; maximum 170 ms | under 60 s each |

All 300 requests were successful new check-ins, with no dropped iterations; the database confirmed 300 distinct checked-in employees. Each agent matched 300 records and together they created 980 proposals. All k6 thresholds passed. A preceding full Node 24 run also passed, with check-in p95 186.50 ms and browsing p95 197.58 ms. The final check-in p95 is relatively close to its target and the maximum check-in was 4.11 s, so repeat independently to establish headroom and tail behavior. The browser-side rendering and full experience were not measured by k6.

The final Node 24 image built and passed the database-enabled suite (1,139 passed, 4 skipped, 1 todo), 21 focused browser tests and 2 Agent Studio tests (1 real-model test skipped). The mock compiler evaluation met all four thresholds locally and in [hosted run 51791353656](https://github.com/farhanlabibahan/Orqestra/actions/runs/51791353656) on the integrated release branch. [Broader hosted verification](https://github.com/farhanlabibahan/Orqestra/actions/runs/51794611282) subsequently passed on `53ef2ef`, including 79 browser journeys (4 skipped) and 2 Agent Studio tests (1 skipped). The Node 24 regression exposed a concurrent AI-interview invitation race; an atomic insert and an eight-request regression addressed it. These checks used synthetic data and do not validate real providers or Prisma Studio's MySQL path. The final k6 summary is retained at `/private/tmp/orqestra-mysql2-check.wnNwz5/load-summary-node24-final.json`.

An independent repeat with a reference-sized database and a separate generator remains outstanding. Do not present this local result as proof of production capacity or full reference-hardware validation.

## Result, 24 Dec 2026 (exploratory; targets failed)

A production Node 22 image ran in Docker on an ARM64 development machine, limited to one CPU and 2 GiB for the app. PostgreSQL 18 and the k6 generator ran in separate containers on the same host; the database did not have a separate small-instance resource limit. The AI provider was mock, and all data and credentials were synthetic. The application was observed near its CPU limit during the run; this observation alone does not establish the bottleneck.

| Measure | Result | Target |
| --- | --- | --- |
| Check-in p95 | 2.75 s | under 500 ms |
| Leave/agents page p95 | 3.13 s | under 1.5 s |
| HTTP errors | 0 of 9,486 requests | under 0.5% |
| Agent runs | 20 succeeded; maximum 303 ms | under 60 s each |

Every agent matched 300 pending requests; together they created 980 proposals. The database held 300 check-ins for 300 distinct employees, and no iterations were dropped. The arrival-rate executor scheduled 301 check-in requests, making one an already-checked-in request; the full run therefore did not exactly match the intended workload. The harness was corrected to cap requests and check for new check-ins, and a shorter 3-employee/2-browser regression passed all checks, including 20 agents. A second fresh database verified the documented migration and fixture setup. See the corrected rerun below.

The k6 summary was retained at `/private/tmp/orqestra-mysql2-check.wnNwz5/load-summary-final.json`. Database counts above were checked before the synthetic database was reset for the short regression; the retained Compose volumes therefore no longer represent the full run. The disposable containers were stopped, with volumes retained.

## Corrected rerun, 24 Dec 2026 (targets still failed)

With the same one-CPU/2-GiB app container, the app rendered the sidebar once instead of rendering desktop and closed mobile copies plus a complete streaming fallback, and the agents page displayed six agents per page. An ARM64 Docker host ran PostgreSQL 18 and k6 separately; the database was not constrained to a reference small instance. The workload used mock AI and synthetic data. Desktop collapse, the mobile drawer, and next/previous agent navigation passed browser checks.

| Measure | Corrected run | Target |
| --- | --- | --- |
| Check-in p95 | 2.14 s | under 500 ms |
| Browsing p95 | 2.49 s | under 1.5 s |
| Agents page p95 | 2.46 s | under 1.5 s |
| Employee leave page p95 | 2.52 s | under 1.5 s |
| HTTP errors | 0 of 11,140 | under 0.5% |
| Agent runs | 20 succeeded; maximum 210 ms | under 60 s each |

The corrected script made exactly 300 check-in attempts, all reported new, with no dropped iterations; the database confirmed 300 distinct checked-in employees. All 20 agents matched 300 records and created 980 proposals in total. All k6 checks passed, but latency thresholds failed. A short earlier CPU profile showed significant React/Next rendering and garbage collection, and the app was observed at approximately 100% of its CPU allocation during the full run. This is evidence of app-side saturation, not a complete causal profile. The corrected k6 summary is retained at `/private/tmp/orqestra-mysql2-check.wnNwz5/load-summary-optimized.json`. The database was reset afterward for a short experiment with a larger V8 young generation; that experiment also failed the latency thresholds, so the runtime setting was not adopted. See the later Node 24 result above.

## Further rerun, 24 Dec 2026 (targets still failed)

Short 100-browser comparisons tested a single combined query for five sidebar badges and, separately, deferring navigation rendering until browser hydration. Both preserved the tested behavior, but neither showed a reliable p95 improvement; both experiments were reverted. The retained change avoids the salary-badge database lookup when the current, freshly verified role cannot manage salary. It does not cache authentication or badge values. The production image built, focused lint and typecheck passed, seven permission tests passed, and desktop/mobile sidebar and pagination interactions passed.

| Measure | Full rerun | Target |
| --- | --- | --- |
| Check-in p95 | 2.14 s | under 500 ms |
| Browsing p95 | 2.68 s | under 1.5 s |
| Agents page / employee leave page p95 | 2.68 s / 2.68 s | under 1.5 s each |
| HTTP errors | 0 of 10,905 | under 0.5% |
| Agent runs | 20 succeeded; maximum 319 ms | under 60 s each |

There were 300 distinct checked-in employees, 300 successful new-check-in responses, no dropped iterations, and 980 proposals from the agents. The app container was limited to one CPU and 2 GiB; Docker reported ten host CPUs, while PostgreSQL and k6 ran separately on the same host. PostgreSQL did not have a reference small-instance resource limit. Since app startup, the CPU cgroup reported throttling in 2,106 of 3,100 quota periods; this supports CPU pressure but does not identify a single cause. The full k6 summary is retained at `/private/tmp/orqestra-mysql2-check.wnNwz5/load-summary-current.json`. The latency targets were still open at this checkpoint; see the later Node 24 result above.

## Result, 11 Dec 2026 (preliminary)

| Scenario | Load | p95 | Target | Errors |
| --- | --- | --- | --- | --- |
| Check-in (the real server action) | 300 employees, one per second over 5 minutes | **28.6 ms** (median 14.4 ms, max 272 ms) | under 500 ms | 0 of 300 |
| Browse leave and agents pages | 100 concurrent users for 5 minutes, 14,900 page loads | **23.1 ms** (median 9.3 ms, max 1.04 s) | under 1.5 s | 0 |
| 20 agents across 300 employees | | **planned** | under 60 s per run | |

All 15,208 requests succeeded (error rate 0 percent, target under 0.5 percent). After the run the database held 300 check-ins for the day.

**Hardware.** This was one Linux container with 4 vCPU (Intel Xeon) and 15 GB of memory. The app (`next start`, production build), PostgreSQL 16 and k6 all shared it. The run used the mock AI provider. This is not the Plan's reference hardware (1 vCPU and 2 GB for the app, plus a small Postgres), so these numbers are not the published result yet. Repeat the run on that hardware before quoting a number.

The old preliminary run did not exercise agents; do not use it to claim the full scenario passed.

An earlier run in the same session sent the 300 check-ins in a burst of 50 at once rather than over 5 minutes. Its check-in p95 was 1.2 s. The burst is harsher than the target describes, but it shows where the limit sits on this hardware.

## Known limits for scale

- The per-IP application limit and the sign-in throttle are held in memory per app process. More than one instance needs a shared store.
- Uploaded files are on local disk until the S3 driver exists. Run one app instance, or use a shared volume.
