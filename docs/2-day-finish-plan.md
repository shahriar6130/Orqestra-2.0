# Orqestra: two-day finish plan

Goal: finish the highest-value release work in 48 hours and leave the project with a clear, defensible showcase/release state.

## Priority order

### P0 — Day 1 morning: establish a passing baseline

- [x] Run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.
- [x] Run the disposable-database regression and browser suite documented in `docs/results/aud010-journeys.md`.
- [x] Record the exact results and any new failures in this plan.
- [x] Do not start feature work until the baseline is green or failures are triaged.

Baseline progress, 23 Dec: lint and typecheck passed. `npm test` outside the sandbox passed 1,042 tests; 96 were skipped and one is todo. The sandboxed run failed because local IPC and loopback sockets were denied. The production build initially failed on a settings prerender error; after moving settings priming behind the request-bound session read, `npm run build` passed. A disposable PostgreSQL 17 cluster was initialized and all 24 migrations applied for browser testing; database-backed and browser results remain pending.

Browser baseline (23 Dec): Vitest browser suite: 61 passed, 8 failed, 4 skipped. Failures: role sign-in timeout, exit not-found wording, duplicate interviewer checkbox locator, mock AI notice expectation, two employee navigation expectations, and two sidebar styling expectations. Agent Studio: 1 passed, 1 failed (expected two matches but observed three), 1 skipped. The focused settings/session unit tests passed (14 tests) and lint passed after the build fix. Browser acceptance is not yet met.

Follow-up: fresh disposable PostgreSQL 17 databases and mock AI: database-enabled regression 1,133 passed, 5 skipped, 1 todo; main browser suite 69 passed, 4 skipped; Agent Studio 2 passed, 1 skipped. A repeat of the eight affected browser files passed 21 tests; a second Agent Studio run passed 2 and skipped 1. No MailHog or real model was configured, so skipped cases remain unverified. The initial revocation failure exposed a five-second session cache; session/account state is now checked on every request, adding a database lookup to authenticated requests. Updated stale browser assertions, scoped the interview selector, and compared the agent map count with its actual run. Lint, typecheck, and the production build passed after these changes.

The disposable PostgreSQL server has been stopped; its cluster remains at `/private/tmp/orqestra-day1-pg.7diAgZ`.

### P0 — Day 1: close the demo-critical browser gaps

Add focused browser tests and fix defects only for these journeys:

- [x] Settings: edit and save one permitted setting; verify an Employee is refused.
- [x] People: search and department-filter the employee list.
- [x] Exit: let an Employee open their own exit case and verify another case is refused.
- [x] Agents: verify list details, then Accept and Dismiss a proposal with a reason (`e2e/agent-studio.spec.ts` passed twice; current UI uses cards rather than columns).
- [x] Hiring: verify offer-form prefill after accepting an offer (full suite and focused repeat passed).
- [x] Hiring: verify interviewer load is visible to HR/Admin.
- [x] Imports: exercise browser upload, preview, row-error download, and apply.
- [x] Reports/API: verify webhook delivery status UI using a synthetic failed delivery and verify Employee access is refused. The delivery worker and public HTTPS delivery remain unverified by this browser test.

Existing coverage: `e2e/offer-prefill.spec.ts` checks the populated employee form, and `e2e/agent-studio.spec.ts` checks agent status, last run and decision counts and exercises proposal acceptance and dismissal. Both passed in the full run and in a repeat.

Acceptance: the focused journeys pass twice, with no authorization regressions and no unrelated UI changes.

23 Dec follow-up: `e2e/day1-p0.spec.ts` and `e2e/aud009-ai.spec.ts` passed twice on fresh disposable PostgreSQL 17 databases (7 tests per run). Settings, search, own/other exit cases, interviewer load, CSV download/apply, and synthetic webhook status were exercised. The first trial exposed an incorrect test expectation for the empty-search message; the corrected test passed both subsequent runs. Agent Studio and offer-prefill were separately verified twice as noted above.

An additional model-card regression verified a saved HTTP provider overrides the mock environment label: the expanded suite passed 8 tests and the provider case passed again independently. No HTTP model call was made. Lint, typecheck and the production build passed.

### P0 — Day 1 afternoon: make the showcase claims accurate

- [x] Update `docs/showcase-readiness-2026-12-15.md` with the new test results and identify its matrix as historical.
- [x] Label AI results by actual source: historical mock and historical local Ollama compiler runs; real-model evidence and bias remain unmeasured.
- [x] Ensure the model card labels mock, historical-local-model, and unmeasured results separately, and reads the active provider from saved settings as well as the environment.
- [x] Add the current limitation list to `docs/demo-release-notes.md` and correct the public documentation's outdated claim that AI-derived evidence never affects applicant order.

### P1 — Day 1 evening: improve release automation

- [x] Add a verified `eval:compile` package/CI command using the mock provider (`eval:compile:check` and `.github/workflows/compiler-evaluation.yml`; hosted run passed on the integrated release branch).
- [x] Make the command fail when evaluation thresholds are missed or unmeasured, without weakening thresholds.
- [x] Run the compiler evaluation and record the measured result honestly.
- [x] Add a short CI/release checklist covering lint, typecheck, tests, build, audit, and E2E (`docs/release-checklist.md`).

23 Dec mock compiler evaluation, synthetic fixtures, fixed reference time `2026-12-23T10:00:00Z`, disposable PostgreSQL 17: valid specifications 28/30 (93.33%; target 90%), semantic matches 24/30 (80%; target 80%), safe rejections 15/15 (100%; target 100%), and dry-run equivalence 25/25 (100%; target 100%). The strict command exited 0. A separate run without a fixture database correctly exited nonzero with dry-run equivalence unmeasured. These are mock results, not a real-model quality or fairness measurement. Result files remain under `/private/tmp/orqestra-day1-pg.7diAgZ/`; hosted GitHub Actions execution has not been verified.

Verification: the threshold test covers each missed and unmeasured metric, and lint, typecheck, environment-template validation and `git diff --check` passed. The disposable PostgreSQL server was stopped after the evaluation.

### P1 — Day 2 morning: accessibility and language pass

- [x] Run a focused keyboard pass on sign-in, dashboard, settings, agents, hiring, and candidate portal.
- [x] Fix the accessibility issues found in that pass: Agent Studio example buttons now expose their visible labels and full example requests to assistive technology.
- [x] Confirm Bangla font loading and conduct a preliminary review of high-traffic Bangla strings. Native-speaker review remains outstanding.
- [x] Run axe on the changed routes and record the result.

24 Dec: `e2e/day2-accessibility.spec.ts` checked serious/critical WCAG 2 A/AA and 2.1 A/AA axe findings, document overflow and the first three keyboard-reachable main controls on sign-in, dashboard, settings, Agent Studio, hiring and a synthetic candidate portal at 1280×800 and 390×844. It also used the keyboard to toggle password visibility and open/escape the withdrawal dialog with focus returned. The original Agent Studio example buttons failed axe's label-content-name-mismatch rule; deriving their accessible names from visible content plus screen-reader example text resolved it. The focused suite, existing axe and accessibility-fix suites passed 7 tests, and the separate Agent Studio suite passed 2 (1 real-model test skipped). Chromium reported Noto Sans Bengali actually rendering the Bangla candidate-portal heading. Eight i18n unit tests passed, including key, nonempty value and placeholder parity for all four English/Bangla catalogues; common attendance, leave, careers, consent and portal strings received a preliminary comparison. This is not a native-speaker, screen-reader or full WCAG review, nor an exhaustive check of every control, color, zoom level or state.

Lint, typecheck, production build and `git diff --check` passed; the disposable PostgreSQL server was stopped after testing.

### P1 — Day 2 afternoon: deployment confidence

- [x] Run `docker compose up -d --build` and verify app startup, migration, scheduler, health, local mail outbox, and backup/restore. The current application has no SMTP transport, so MailHog delivery is not applicable; real Brevo delivery remains unverified.
- [x] Run the deployment guide on a clean machine if one is available; otherwise mark this explicitly as deferred. Deferred: an independent tester and clean machine are not available in this session.
- [x] Run `npm audit` and `npm audit --omit=dev`.
- [x] Remove or document any disposable containers and temporary test databases.

Dependency audit (24 Dec): production-only audit reported 0 vulnerabilities. The full audit reported 2 high-severity package entries, `mysql2@3.24.4` and its parent `prisma@7.10.1`, for GHSA-f763-mv98-7rv9. Prisma pins mysql2 exactly; the app schema uses PostgreSQL and no application mysql2 imports were found, but complete non-reachability is not established, and the Docker image includes development dependencies. npm proposes a breaking Prisma 8 upgrade; no forced upgrade was applied. Assess and resolve the advisory before production release.

Compose rehearsal (24 Dec): repaired a duplicated malformed section in `docker-compose.yml`, passed `SETUP_KEY` to the app, and copied the documented CLI scripts into the image. A separate project `orqestra-day2-check`, test-only env file and loopback port 34329 built and started PostgreSQL 18, migration, app and scheduler. Database/app health passed; 24 migrations were present, the setup-key prompt displayed, the scheduler remained running with no failure in its logs and the scheduler container's authenticated cron request returned HTTP 200. The outbox transport wrote a synthetic message which the documented CLI displayed before and after an app restart. `deploy/backup.sh` produced a dump; restoring it into a separate disposable database preserved a synthetic marker and all 24 migration records. No real email, OIDC, model or public webhook was contacted. Build-stage Prisma emitted OpenSSL-detection warnings, though the runtime migration and checks succeeded; review the build environment if they recur.

The isolated project's containers are stopped, not deleted. Its volumes `orqestra-day2-check_dbdata` and `orqestra-day2-check_storage`, image `orqestra-day2-check:local`, network and synthetic backup remain for inspection. Temporary configuration and backup: `/private/tmp/orqestra-deploy-check.xC4dh9`. The separate local PostgreSQL cluster `/private/tmp/orqestra-day1-pg.7diAgZ` is also stopped and retains synthetic test databases and evaluation results. No other projects or databases were removed.

### P1 — Day 2 late afternoon: final verification and handoff

- [x] Run the complete regression suite one final time after all changes.
- [x] Run `git diff --check` and confirm `git status` is clean except for intended changes.
- [x] Update the requirement matrix and showcase-readiness report (later evidence is clearly separated from the historical 15 December matrix counts).
- [x] Create a short “known limitations” section covering correction requests, real-model evaluation, load testing, real external providers, and unsupported interview workflows (`docs/demo-release-notes.md`).
- [x] Commit the work with a focused message.

Final verification (24 Dec): lint, typecheck before and after build, production build, environment-template validation and `git diff --check` passed. With fresh disposable PostgreSQL 17 databases, the database-enabled suite passed 1,139 tests with 4 skipped and 1 todo. The complete Vitest browser suite passed 79 with 4 skipped, and Agent Studio passed 2 with 1 real-model test skipped. No real mail, OIDC, AI model or public webhook was used; skipped tests are not passes. The PostgreSQL cluster was stopped and retains the `orqestra_final_*`, `orqestra_aud*_final*` and `orqestra_eval_final` synthetic databases under `/private/tmp/orqestra-day1-pg.7diAgZ`. Full npm audit remains open as documented above, and independent clean-machine and hosted CI runs remain outstanding.

### Remaining release risks

- [x] Resolve and verify GHSA-f763-mv98-7rv9 in Prisma's `mysql2` dependency; document any compatibility tradeoff.
- [ ] Revisit the scoped `prisma > mysql2` override when Prisma publishes a compatible release with its own patched dependency; test before removing it.
- [x] Verify the hosted mock compiler workflow on an integrated release branch.
- [x] Confirm the hosted release-verification workflow passes lint, typecheck, database regression, build, audits, and browser journeys on the integrated revision.
- [x] Restore the skipped interview-handoff integration coverage and exercise the empty-installation setup journeys locally with disposable databases.
- [x] Verify the expanded interview and empty-installation coverage in hosted CI.
- [x] Repeat the automated desktop/mobile accessibility matrix and fix the Reports keyboard-scrolling finding.
- [x] Verify the Reports and first-company test fixes in hosted CI.
- [x] Reverify the first-company role selection and independent-marking changes in hosted CI after the later failures below.
- [ ] Have an independent person follow the deployment guide on a clean machine and record the result.
- [ ] Select a production model, obtain independent human evidence labels, and run real-model evidence and bias evaluations before claiming model quality or fairness.
- [ ] Validate the Ollama hiring-evidence change across representative inputs and hardware before relying on it for real hiring; the 26 December synthetic check passed but was still slow.
- [x] Prepare separate blind human-marking packets and validate their merge without creating or claiming human judgments.
- [x] Implement and exercise a synthetic k6 workload with check-ins, browsing and 20 scheduled agents; verify setup on a second fresh database.
- [x] Profile the failing workload, reduce duplicate sidebar rendering, paginate the agents page, and rerun the corrected full synthetic workload.
- [x] Investigate shared sidebar cost, test alternatives, and repeat the full synthetic workload after removing an unnecessary employee salary-badge lookup.
- [x] Compare Node 24 against Node 22, run database and browser compatibility regressions, and verify the mock compiler workflow locally.
- [x] Fix the concurrent AI-interview invitation race exposed by the Node 24 regression and verify eight simultaneous requests create one interview and make one email attempt.
- [x] Meet all load-test thresholds in two local Node 24 runs with a one-CPU/2-GiB app container.
- [ ] Repeat the full test independently on representative reference hardware with a separately sized PostgreSQL instance and load generator; verify headroom and tail latency.
- [ ] Decide and implement the candidate correction-request workflow (OQ-09), if required for release.
- [ ] Complete native Bangla, screen-reader and broader accessibility review; validate commercial OIDC, production email and public HTTPS webhook delivery when test accounts and endpoints are available.
- [ ] Decide whether the deployment requires S3/shared file storage, interview rescheduling/cancellation, reminders or per-round scorecards; these are not implemented or validated as full workflows.
- [x] Add a company-managed candidate portal address with a localhost option and an easier self-hosted setup helper.
- [ ] Independently deploy a company with public DNS, HTTPS and real email, then verify candidate links from another device.

Prisma/mysql2 follow-up (24 Dec): Prisma 7.10.1 pins mysql2 3.24.4; the advisory lists versions through 3.24.6 as affected and 3.25.0 as patched. The application uses PostgreSQL, but its Docker image includes this dependency. A scoped `prisma > mysql2` override to 3.25.0 was tested in an isolated copy, then applied to the workspace. Full and production npm audits both reported 0 vulnerabilities. The clean install, Prisma generation/validation, 24 migrations, lint, typecheck, Node 22 image build and isolated PostgreSQL 18 container startup/health passed. The database suite passed 1,139 tests (4 skipped, 1 todo); the browser suite passed 79 (4 skipped) and Agent Studio passed 2 (1 real-model test skipped). Prisma remains 7.10.1. The override departs from Prisma's exact pin; PostgreSQL workflows were tested, but Prisma Studio's MySQL path and real external providers were not. The build still emitted the previously observed OpenSSL-detection warnings in the build stage. See [the advisory](https://github.com/advisories/GHSA-f763-mv98-7rv9).

Load follow-up (24 Dec): an exploratory five-minute run with a one-CPU/2-GiB app container and synthetic PostgreSQL data measured check-in p95 2.75 s and browsing p95 3.13 s, both above target; 0 of 9,486 HTTP requests failed. The database contained 300 distinct check-ins and 20 successful agent runs, each matching 300 requests and producing 980 proposals in total. One extra check-in request was scheduled; the harness was corrected afterward. The database container was not limited to the reference small-instance size. Details and reproduction steps: [scale test](scale.md).

Corrected load rerun (24 Dec): after reducing duplicate sidebar rendering and paginating agent cards, the full five-minute test sent exactly 300 newly created check-ins, with 0 dropped iterations and 0 HTTP failures among 11,140 requests. All 20 agents succeeded and created 980 proposals; the slowest run took 210 ms. Check-in p95 was 2.14 s (target <500 ms) and browsing p95 2.49 s (target <1.5 s), so the release risk remained open at that checkpoint. Both pages were similarly slow; a CPU profile and container sampling showed substantial rendering/garbage collection and a saturated app CPU. A temporary V8 young-generation adjustment still missed both targets and was not adopted. The production image built; focused lint and typecheck passed; five sidebar/accessibility browser tests and separate desktop/mobile and pagination checks passed. PostgreSQL was not separately limited to reference hardware. See [scale test](scale.md).

Further load follow-up (24 Dec): a consolidated sidebar badge query and deferred client navigation did not show a reliable latency benefit in short comparisons and were reverted; navigation therefore remains server-rendered. The retained change skips the salary-badge query when the freshly verified role cannot manage salary. The rebuilt app passed focused lint, typecheck, seven permission tests and desktop/mobile navigation checks. In the subsequent corrected five-minute run, check-in p95 was 2.14 s and browsing p95 2.68 s; both targets failed. There were 0 HTTP failures among 10,905 requests and 0 dropped iterations. The database confirmed 300 distinct new check-ins and 20 successful agent runs (980 proposals; maximum 319 ms). The app container reported quota throttling during 2,106 of 3,100 CPU periods since startup. The database was not separately limited to the reference size. See [scale test](scale.md).

Node 24 load follow-up (24 Dec): profiling showed substantial asynchronous-context overhead on Node 22. The final image uses Node 24.24.0; the five-minute run measured check-in p95 402.88 ms and browsing p95 329.07 ms, with 0 HTTP failures among 14,690 requests and no dropped iterations. PostgreSQL confirmed 300 distinct check-ins and 20 successful agents, each matching 300 records, producing 980 proposals in total; maximum agent duration was 170 ms. A prior Node 24 run also passed the thresholds. The app was capped at one CPU and 2 GiB, while PostgreSQL and k6 ran in separate containers on the same ARM64 host; the database was not restricted to a reference small-instance size. This is local synthetic evidence, not an independent reference-hardware result. A clean Node 24 database suite passed 1,139 tests (4 skipped, 1 todo); 21 focused browser tests and 2 Agent Studio tests passed (1 real-model test skipped), and the mock compiler workflow passed locally. The initial regression exposed a concurrent AI-interview invitation race; an atomic insert fixed it and an eight-request regression passed. Hosted CI and real providers remain unverified. See [scale test](scale.md).

Hosted compiler follow-up (25 Dec): [GitHub Actions run 51791353656](https://github.com/farhanlabibahan/Orqestra/actions/runs/51791353656) passed on integration commit `23cdbe29`, which contains the release commit and the then-current remote main. On hosted Node 24 and PostgreSQL 17, clean install, migrations, synthetic fixture seeding, all four mock compiler thresholds, and artifact upload passed: valid specifications 28/30, semantic matches 24/30, safe rejections 15/15, dry-run equivalence 25/25. This workflow does not run the other release checks. A separate release-verification workflow has been added; its hosted result must be checked independently. The original checkout's local `main` remains separate from the integrated CI branch.

Hosted release verification follow-up (25 Dec): [run 51793071267](https://github.com/farhanlabibahan/Orqestra/actions/runs/51793071267) passed lint, typecheck, database regression, build and both npm audits; browser journeys had 78 passes, 4 skips and 1 failure in the concurrent check-in test. The test directly changed a cached calendar and did not reload the streamed page. It now prewarms the calendar, waits for the page to settle, and retries until the fixture change is visible before exercising both check-ins; the targeted regression passed locally against disposable PostgreSQL. The subsequent full hosted rerun is recorded below.

Hosted rerun (25 Dec): [release verification run 51794611282](https://github.com/farhanlabibahan/Orqestra/actions/runs/51794611282) passed on integrated revision `53ef2ef`. Lint, typecheck, build and both audits passed, with zero audit vulnerabilities; the database suite had 1,139 passes, 4 skips and 1 todo; browser journeys had 79 passes and 4 skips; Agent Studio had 2 passes and 1 real-model skip. The [compiler evaluation](https://github.com/farhanlabibahan/Orqestra/actions/runs/51794611320) also passed on that revision. A separate full local browser run on the same revision had the same pass and skip counts. These are synthetic/mock checks, and the integrated branch has not been merged into remote main.

Prisma follow-up (25 Dec): the registry still lists 7.10.1 as the latest 7.x release. Prisma 8.0.1 declares mysql2 3.26.1, but is a major upgrade and has not been validated here; retain the tested scoped override until a suitable upgrade is evaluated.

Final-branch CI follow-up (25 Dec): [release verification run 51795617034](https://github.com/farhanlabibahan/Orqestra/actions/runs/51795617034) and [compiler evaluation run 51795617007](https://github.com/farhanlabibahan/Orqestra/actions/runs/51795617007) passed on `e58da7b`, the documentation-only follow-up to the previously verified code. Inspection revealed that four AUD-005 interview handoff and synthetic-mail tests were skipped because CI's disposable database name did not satisfy their safety guard. CI now creates the required `aud005` database and verifies those tests are not skipped; all four passed locally against a freshly migrated disposable database. The empty-installation entrance and first-company setup tests also passed separately on fresh disposable databases after updating the setup test for the current form; CI now runs them separately to avoid their shared-state ordering dependency. The expanded hosted result is recorded below. The setup checks do not replace an independent clean-machine deployment, and the email test stubs the external API.

Expanded hosted verification (25 Dec): [run 51796697553](https://github.com/farhanlabibahan/Orqestra/actions/runs/51796697553) and [compiler run 51796697469](https://github.com/farhanlabibahan/Orqestra/actions/runs/51796697469) passed on integrated revision `014c0b7`. The database suite passed 1,143 tests with 1 todo and no skipped tests; its explicit AUD-005 coverage guard passed. The seeded browser suite passed 79 with 4 skipped, Agent Studio passed 2 with 1 real-model skip, and the separate first-company and empty-installation redirect checks each passed. Both npm audits reported zero vulnerabilities. A separate local outage journey passed with a deliberately unreachable AI endpoint and disposable data; this is not a real-provider test. Independent deployment and provider verification remain open.

Accessibility and CI follow-up (25 Dec): the current 56-view desktop/mobile axe matrix found one serious issue: the Reports table's mobile scroll region was not keyboard accessible. The Reports table now uses the shared named, focusable scroll region and localized scrolling hint. The repeated scan completed 56 visits with no recorded errors, axe violations or document overflow; focused keyboard/axe tests passed 3 tests, including reaching and scrolling Reports with the keyboard. Lint and typecheck passed. Screenshots and JSON are synthetic, temporary evidence under `/private/tmp/orqestra-aud013-release-fixed-20261225`. This does not replace screen-reader or native Bangla review. The later [hosted run 51797946878](https://github.com/farhanlabibahan/Orqestra/actions/runs/51797946878) failed its first-company test after the browser reached the expected activation URL but waited for a navigation lifecycle event; the test now checks the URL directly and verifies the usable sign-in field. The subsequent hosted result is recorded below.

Hosted recheck (25 Dec): [release verification run 51808717943](https://github.com/farhanlabibahan/Orqestra/actions/runs/51808717943) and [compiler evaluation run 51808717840](https://github.com/farhanlabibahan/Orqestra/actions/runs/51808717840) passed on integrated revision `f5e49b4`, including the Reports keyboard regression and first-company setup journey. Independent accessibility, deployment and production-provider checks remain open.

Independent marking preparation (25 Dec): the [evidence marking guide](../evals/evidence/README.md) now describes generating separate reviewer packets that omit designed answers, existing marks and model output. A merge utility checks the dataset and role, rejects incomplete or duplicate judgments and refuses to overwrite an existing output. Six focused tests, lint, typecheck and a synthetic CLI prepare/merge/overwrite rehearsal passed. No actual reviewer judgments were made; reviewers' identity and independence, all 180 paired marks, and real-model evaluations remain outstanding.

Later hosted follow-up (25 Dec): the documentation-only [run 51809939150](https://github.com/farhanlabibahan/Orqestra/actions/runs/51809939150) failed first-company setup: the intended admin activation reached the employee entrance. This is consistent with the test selecting a controlled role before hydration, but the cause is not confirmed. The test now selects the role after interacting with the form and verifies the persisted role before activation; a fresh local setup journey passed. The subsequent [run 51810541394](https://github.com/farhanlabibahan/Orqestra/actions/runs/51810541394) encountered an `onnxruntime-node` installation download timeout in the regression job; it did not reach project tests in that job. Hosted verification of these updates remains open.

Further hosted follow-up (25 Dec): [run 51811290252](https://github.com/farhanlabibahan/Orqestra/actions/runs/51811290252) passed the database, build and audit job but failed the first-company journey before an invite link appeared. The test now waits for a controlled input's dependent email suggestion to update before selecting the role and filling the remaining fields; it also verifies the persisted role. The full setup journey passed locally on a fresh disposable database. The subsequent hosted result is recorded below.

Final hosted follow-up (25 Dec): [release verification run 51812905338](https://github.com/farhanlabibahan/Orqestra/actions/runs/51812905338) and [compiler evaluation run 51812905301](https://github.com/farhanlabibahan/Orqestra/actions/runs/51812905301) passed on integrated revision `85b2db0`, including the new independent-marking tests, database regression, audits, full browser suite and first-company setup. Passing this run does not establish that the earlier intermittent setup issue cannot recur. Independent human marking, real-provider evaluations and the other open release risks remain outstanding.

Local Ollama agent follow-up (25 Dec): configured the running app to use local Ollama `qwen3.5:9b`; its health endpoint reported PostgreSQL healthy and `ollama` active. The opt-in real-model Agent Studio browser test passed against a separate disposable PostgreSQL database: the handover example compiled with the model rather than the built-in fallback, and the dry-run results screen opened. The test took about 1.5 minutes including model startup. This is one synthetic example, not a complete production-model evidence or fairness evaluation; independent human marking and broader real-model evaluation remain open. The separate test cluster was stopped after the run.

Local hiring and chat follow-up (25 Dec): on isolated synthetic PostgreSQL data, the standard hiring browser suite passed all 3 checks with mock AI. A real Ollama `qwen3.5:9b` Orqi company-overview check passed when run alone (108 seconds for the entire browser test). The real-model hiring evidence check timed out after two 120-second attempts in two separate test runs, including a standalone retry; it is not ready to rely on for a live presentation. One concurrent mock hiring retest timed out under heavy load, but a subsequent isolated run passed. The opt-in `e2e/ollama-hiring-chat.spec.ts` captures real-model status and must be run only against a disposable database via the E2E harness. This evidence does not establish model quality or fairness. See the previous paragraph for the separate agent-compiler result.

Self-hosted portal follow-up (25 Dec): company administrators can view and change the candidate portal origin in Settings → Website, including a localhost address for a demo; candidate signup, interview, application, offer and slot links use it. A guided company-stack helper supports local or public HTTPS origins and generates a private setup key and sample proxy configuration. Browser checks on disposable PostgreSQL verified saving/resetting the setting, candidate links and mocked signup/interview email addresses; hiring and candidate-rights journeys also passed. A further 22 portal/interview/audit integration tests passed against disposable PostgreSQL. Lint, typecheck, production build and the non-database suite passed (1,055 tests; 96 skipped and 1 todo). A generated public Compose file validated without starting containers. Domain, DNS, HTTPS routing and real email remain operator responsibilities and have not been independently deployed or verified. A setup unit test was found overwriting the running app's AI settings; it now mocks the settings writer, and the local Ollama configuration was restored and verified unchanged by the full test run.

Showcase recheck (26 Dec): the local app health endpoint reported PostgreSQL healthy and Ollama active. A fresh disposable PostgreSQL browser run passed the real `qwen3.5:9b` Agent Studio compile and dry-run journey. The public demo loaded the dashboard, hiring, pipeline, Agent Studio, Orqi and jobs pages without browser errors; this was a read-only route check, not a full workflow or a real-model test. The advertising page's desktop and mobile download links were checked with and without JavaScript, and misleading hiring and redaction claims were corrected. The release ZIP passed an integrity check, and an earlier isolated Docker install reached a healthy database and setup page. [Hosted verification](https://github.com/farhanlabibahan/Orqestra/actions/runs/51830397240) passed its browser, database, lint and build jobs. These checks do not resolve the remaining production-readiness and real-model evaluation risks above.

Ollama hiring follow-up (26 Dec): a synthetic real-model evidence check timed out twice with a 180-second per-attempt limit. A targeted change requests reduced reasoning for Ollama evidence checks and gives them a 60-second default per attempt when no timeout is configured. With `qwen3.5:9b` and disposable PostgreSQL, the corrected browser journey passed with a valid model response in about 36 seconds. The change does not establish evidence quality or fairness, and results and timing may vary. Existing saved timeouts remain authoritative. A separate Orqi real-model browser check passed but its action took about four minutes under the test load; keep the mock or a prepared example as a clearly identified fallback.

Orqi latency follow-up (26 Dec): the Ollama provider now also requests reduced reasoning for assistant calls. A real `qwen3.5:9b` company-overview browser test on disposable PostgreSQL passed in about 33 seconds and showed that it used the company overview lookup. The earlier roughly four-minute run used different test conditions, so this is not a controlled benchmark. Permission checks and read-only tool execution remain in place; one synthetic question does not establish answer quality or performance for other questions or models.

Sign-in hydration follow-up (26 Dec): Orqestra-2.0's development CI hit a Next.js `Map maximum size exceeded` error after loading the employee sign-in page. A separate no-JavaScript test reproduced an early-submit hang but not that exact map error, so the cause of the original crash is unconfirmed. Sign-in now waits for hydration before submission and displays a loading message. The fork's complete local browser suite (80 passed, six skipped; Agent Studio two passed, one skipped) and [hosted verification](https://github.com/shahriar6130/Orqestra-2.0/actions/runs/51843971339) passed with the guard. JavaScript is required for sign-in; continue monitoring development CI for recurrence.

First-company CI follow-up (26 Dec): [v0.1.3 verification](https://github.com/farhanlabibahan/Orqestra/actions/runs/51835260393) passed lint, database regression, build and the main browser suite, but failed first-company employee creation when the name change did not update the suggested email. This is consistent with input arriving before client hydration; the exact cause was not proven. The account form now stays disabled until its controlled inputs are ready. A fresh disposable-database browser journey passed, including a check that the unhydrated form is disabled, followed by employee and admin account creation. A hosted rerun is needed to confirm the fix under CI conditions.

Development-server follow-up (26 Dec): [Orqestra-2.0 browser CI](https://github.com/shahriar6130/Orqestra-2.0/actions/runs/51839203394) failed after Next.js development async tracking reported `Map maximum size exceeded`; a later hosted run passed. A separate no-JavaScript browser test reproduced a hanging sign-in submission before hydration, but did not reproduce the exact map error, so its relationship to the original crash is not proven. Sign-in now prevents submission until hydration, displays a loading message and keeps accessible button contrast. Disposable PostgreSQL tests covered disabled and Enter-key submission before hydration, incorrect-password handling, accessibility, role entrances and the full browser suite (80 passed, six skipped; Agent Studio two passed, one skipped). Monitor hosted runs for recurrence; this does not establish that all causes of the intermittent Next.js crash are fixed.

## Explicitly defer beyond two days

These should not block the two-day finish unless they are required for a specific live launch:

- Human marking of all 180 evidence rows.
- Real-provider AI evidence and bias evaluation.
- Repeat the passing local load test independently with a reference-sized PostgreSQL instance and separate generator.
- Candidate correction-request workflow (FR-M17-05 / OQ-09).
- Full screen-reader, native Bangla-speaker, and comprehensive WCAG review.
- Interview rescheduling, cancellation, reminders, and per-round scorecards.
- S3 storage implementation.
- Commercial OIDC, production SMTP, and public HTTPS webhook validation.

## Definition of done after two days

- All P0 items are complete or have a written, reproducible blocker.
- The focused browser journeys pass twice.
- Lint, typecheck, unit/integration tests, build, audit, and E2E results are recorded.
- Demo and release documentation make no unsupported production or AI-quality claims.
- Remaining gaps are explicitly tracked as deferred work, not silently treated as complete.
