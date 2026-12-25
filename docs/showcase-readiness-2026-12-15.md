# Orqestra showcase-readiness report

Date: 15 December 2026. Source: the 16 audit tickets (AUD-001 to AUD-016, with AUD-007 and AUD-015 handled together),
recorded in `docs/implementation-progress.md`, and the reconciled matrix in `docs/audit-requirement-matrix-2026-12-15.md`.

**This is a showcase-readiness assessment, not a production-readiness claim.** Passing tests here do not establish
production readiness.

## Requirement reconciliation (161 functional requirements)

The following counts and row assessments are the historical 15 December audit snapshot, not a current count. Subsequent product and test changes are described in the verification update below.

| Status | Count |
|---|---|
| Implemented and verified | 114 |
| Implemented with accepted deviation (FR-M1-03, custom sessions instead of Auth.js, accepted under AUD-014) | 1 |
| Implemented but unverified | 34 |
| Needs improvement | 6 |
| Needs configuration | 3 |
| Partially implemented | 2 |
| Missing (FR-M17-05, correction requests; scope decision OQ-09 is still open) | 1 |

Eight rows were upgraded during final reconciliation from ticket evidence already recorded (FR-M5-07, FR-M12-03, FR-M12-04,
FR-M14-02, FR-M14-03, FR-M17-04, FR-M20-04, and FR-M1-03 re-labelled). Nine more were verified by AUD-010 itself. Rows
not listed as verified below keep their status because no passing test or recorded check covers the requirement text.

## Verification update — 23 December 2026

- On disposable PostgreSQL 17, the database-enabled unit/integration run passed 1,133 tests, with 5 skipped and 1 todo. A full browser run passed 69 tests with 4 skipped; Agent Studio passed 2 with 1 real-model test skipped. A focused repeat of the repaired browser files passed 21 tests, and a second Agent Studio run passed 2 with 1 skipped.
- Lint, typecheck and production build passed after the session revocation change. MailHog and a production model were not configured in this run; skipped checks are not passes. Session validation now queries the database on each authenticated request, so revocation is immediate but database latency may affect page response time.
- The focused Day 1 browser tests passed twice (7 tests each): settings save and Employee refusal; employee search and department filter; own and unrelated exit-case access; interviewer-load labels for HR and Super Admin; CSV preview, error download and apply; synthetic failed webhook status and Employee refusal; and mock model-card labels. The separate Agent Studio and offer-prefill tests also passed twice. These checks do not establish a working webhook delivery worker or public HTTPS delivery.
- The historical compiler result below is superseded by dated artifacts from 22 December: the mock `compile-agent-v3` run recorded 93.33% valid specs, and a historical local Ollama `qwen3.5:9b` run with the same prompt recorded 100%. Those specific runs are not evidence of production-model quality, hiring quality or fairness. Evidence and bias results are still mock-only; two independent human markers and real-model evidence/bias runs remain outstanding. See the model card for per-run labels and dates.

## Deployment and accessibility update — 24 December 2026

- The current Compose stack was built and started with isolated PostgreSQL 18 and test-only credentials. Health and migration passed; the scheduler container's authenticated cron request returned HTTP 200; a synthetic local-outbox message survived app restart; and a backup restored into a separate database with its test record and 24 migration records. No real email, OIDC, AI or public webhook was contacted. An independent clean-machine trial remains outstanding.
- The production-only npm audit reported 0 vulnerabilities. The full audit reported two high-severity package entries for `mysql2@3.24.4` and its parent Prisma (GHSA-f763-mv98-7rv9). The app uses PostgreSQL, but the runtime image includes development dependencies and complete non-reachability has not been established. Resolve or formally assess this before production.
- Keyboard and axe checks sampled six showcase routes at desktop and mobile widths; an Agent Studio accessible-name defect was fixed. Chromium confirmed Bangla portal text rendered with Noto Sans Bengali, and catalogue keys and placeholders matched. This is not a native-speaker, screen-reader or full WCAG review. See `docs/aud013-accessibility-audit.md`.

## Final regression — 24 December 2026

Against fresh disposable PostgreSQL 17 databases, the database-enabled unit/integration suite passed 1,139 tests, with 4 skipped and 1 todo. The full Vitest browser suite passed 79 tests with 4 skipped; the separate Agent Studio Playwright suite passed 2 with the real-model test skipped. Synthetic data and the mock AI provider were used. Lint, typecheck before and after the production build, and the build passed. At that checkpoint, skipped tests, hosted CI, real external services, independent clean-machine deployment and the full load test remained unverified; see the later follow-ups below for updated findings.

### Dependency follow-up

After that regression, the Prisma/mysql2 advisory was addressed by overriding only Prisma's mysql2 to 3.25.0. Full and production npm audits returned zero vulnerabilities. A clean install, schema validation, migrations, full database and browser regressions, and a Node 22 Docker image with PostgreSQL 18 startup/health passed in an isolated copy. This override departs from Prisma 7.10.1's exact pin; its MySQL-specific Studio path was not tested. Reassess when Prisma updates its own dependency. The earlier audit finding above is historical, not a current audit result.

## Historical verification state — 15 December

- Last full regression (AUD-010, disposable PostgreSQL 18 and MailHog): `npx vitest run --maxWorkers=1` 702 passed, 6 skipped, 1 todo; lint, typecheck before and after production build, build, `npm audit` (0 vulnerabilities) and `git diff --check` passed; two automated `npm run e2e` rehearsals each passed 64 browser tests (4 skipped) and 2 Agent Studio Playwright tests.
- After that run only documentation and matrix text changed (matrix reconciliation, this report and the progress document); no code was re-run for those edits.
- Rehearsals were automated, not witnessed by a person.

## Remaining limitations and unverified claims

- **AI quality:** the 15 December mock compiler scored 80%; later mock and local-model compiler artifacts are noted above. Evidence agreement was 62.8% against designed labels (not human marks), against an 85% target; bias results hold by construction for the mock. Real-model evidence and bias evaluations and independent human marks for the 180 evidence rows remain outstanding. Describe each result by its actual provider and date.
- **External services:** only local test services were used for OIDC, webhooks and SMTP (MailHog); no commercial OIDC provider, real public-HTTPS webhook receiver or real mail provider. The hosted mock compiler and [broader release verification](https://github.com/farhanlabibahan/Orqestra/actions/runs/51794611282) passed on the integrated release branch. S3 storage is unimplemented; local disk was tested.
- **Deployment:** the Compose stack was exercised on the development machine, not by an independent person on a clean machine (FR-M12-05). The local default Turbopack build hits `EPERM` in the sandbox; Docker builds were used for build evidence. The demo workspace is single-operator and process-wide, not multi-user isolation (AUD-008 decision).
- **Scale:** the final Node 24 image met the local k6 thresholds on a one-CPU/2-GiB app container. PostgreSQL was not separately limited to the reference size; an independent run with a separate generator remains outstanding. See [scale test](scale.md).
- **Interviews and communication:** rescheduling, cancellation, automatic reminders and per-round scorecards are unsupported; an SMTP acceptance is not delivery proof and a retry after a lost response can duplicate mail (AUD-005).
- **Data handling:** correction requests do not exist (OQ-09). Deletion retries depend on the scheduler and original storage mount (AUD-011).
- **Accessibility and language:** axe passes on the audited routes and keyboard journeys were checked, but no screen-reader review, native Bangla-speaker review or full WCAG audit was done (AUD-013).
- **Dependencies:** the `@prisma/config` override pins `effect` 3.22.1, which departs from Prisma 7.10.1's exact pin; it is not Prisma-supported (AUD-007/015). The December 15 dependency assessment predates the current mail implementation.
- **Test coverage:** The December 15 AUD-010 table below is historical; the December 23 browser checks above cover several previously open journeys. Webhook worker delivery and external-service operation remain unverified. See `docs/results/aud010-journeys.md` for the original audit and `docs/2-day-finish-plan.md` for the newer evidence.
- **Process:** the Effect override, secrets and containers used in verification were disposable; no production data or production credentials were used in any ticket.

## Rows that are not "Implemented and verified"

| Row | Status | Note |
|---|---|---|
| FR-M1-03 | Implemented with accepted deviation | Reconciled 15 Dec 2026. AUD-014: user accepted the custom signed-cookie session architecture in place of Auth.js/JWT; server-side revocation and replay tests passed. See `docs/implementation-progress.md`. |
| FR-M1-04 | Implemented but unverified | Provisioning needs a real-role browser journey. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M1-07 | Implemented but unverified | Settings permissions/defaults need a page-level pass. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M2-01 | Implemented but unverified | Invite delivery is configuration-dependent; event/mailbox path needs confirmation. |
| FR-M2-05 | Implemented but unverified | Permitted-role rendering was not comprehensively rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M3-07 | Needs improvement | Load evidence is preliminary and misses the full stated scenario. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M5-06 | Implemented but unverified | Exit pages were not rendered in this continuation. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-17 | Implemented but unverified | Agent list/review/inbox browser coverage is incomplete. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-18 | Implemented but unverified | Agent Studio browser coverage is limited. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-19 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-20 | Implemented but unverified | Dry-run persistence/UI table need a real DB journey. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-21 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-22 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-23 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M7-24 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M8-04 | Implemented but unverified | Email delivery and timezone behavior need an external-service test. |
| FR-M8-05 | Implemented but unverified | Cron invocation was not exercised against a deployment. |
| FR-M11-01 | Needs improvement | Mock valid-spec rate is 80% vs 90%; real-model result is below target. |
| FR-M11-02 | Verified with mock provider | The CI/package command passed on synthetic fixtures; real-model quality remains unverified. |
| FR-M11-03 | Needs improvement | Evidence agreement is mock-only and 62.8%; human markers/production run remain. |
| FR-M11-04 | Needs improvement | 120/120 bias result is mock-only; production-model run remains. |
| FR-M11-05 | Implemented but unverified | Published table must be updated when real results exist. |
| FR-M11-06 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. |
| FR-M11-07 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. |
| FR-M11-08 | Implemented but unverified | Implementation/test hooks exist, but the complete acceptance journey was not verified in this audit. |
| FR-M12-01 | Partially implemented | Workflow exists, but runner/config gaps and no current GitHub run evidence remain. |
| FR-M12-05 | Needs configuration | Clean-machine trial is explicitly not done. |
| FR-M12-06 | Needs improvement | Scale report is preliminary and leaves portions planned. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M14-04 | Implemented but unverified | Pure load calculation tested; role-level page journey is not. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M15-04 | Implemented but unverified | Acceptance opens prefill route; form population needs complete journey check. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M16-03 | Implemented but unverified | Withdrawal/anonymisation exists; grace/export need portal verification. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M16-05 | Needs configuration | Templates exist; actual SMTP delivery is unverified. |
| FR-M17-01 | Implemented but unverified | Core tests exist; full portal/API/retention journey was not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M17-02 | Implemented but unverified | Core tests exist; full portal/API/retention journey was not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M17-03 | Implemented but unverified | Core tests exist; full portal/API/retention journey was not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M17-05 | Missing | Correction requests are TBD (OQ-09); no approved behavior exists. |
| FR-M18-01 | Implemented but unverified | Routes/scope logic exist; live route checks remain. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M18-03 | Implemented but unverified | Signing logic tested; receiver/replay/live delivery remain. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M18-04 | Implemented but unverified | Retry logic tested in domain; worker/UI not verified. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M18-05 | Implemented but unverified | Domain tests exist; live endpoint/browser workflow remains unverified. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M19-01 | Implemented but unverified | KPI/CSV logic exists; live report/export not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M20-01 | Partially implemented | Employee-facing catalogues exist; coverage is not all-page. |
| FR-M20-02 | Implemented but unverified | Font dependency/import exists; bundled/rendered Bangla needs confirmation. |
| FR-M20-03 | Needs improvement | No full manual keyboard/contrast/responsive pass completed. |
| FR-M21-01 | Implemented but unverified | Parsers/tests exist; UI/file workflow not rerun. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M21-02 | Implemented but unverified | Dry-run/apply tested; browser/download/transaction journey open. AUD-010 (15 Dec 2026): partial evidence added; remaining limits are listed in `docs/results/aud010-journeys.md`. |
| FR-M22-01 | Implemented but unverified | Mock-provider evidence exists; real provider and loopback run unavailable. |
