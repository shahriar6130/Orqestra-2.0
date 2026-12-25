# CI and release checklist

Run these checks against the exact revision being released; record the date, revision, results, skipped tests, and environment in the release record. Use disposable test databases and synthetic data for tests.

- [ ] `npm run lint` and `npm run typecheck`.
- [ ] `npm test` plus the database-enabled regression described in `docs/results/aud010-journeys.md`. Record skips; tests without their database or mail prerequisites do not verify those paths.
- [ ] `npm run build` and `git diff --check`.
- [ ] `npm audit` and `npm audit --omit=dev`; investigate any findings.
- [ ] On a freshly migrated disposable local `orqestra_eval...` database, set `COMPILE_EVAL_DATABASE_URL` and `COMPILE_EVAL_AT`, run `npm run eval:compile:fixtures`, then `npm run eval:compile:check -- --at=<same-timestamp> --out-dir=<absolute-path>`. All four metrics must be measured and meet their targets; preserve the result. See `evals/README.md`.
- [ ] Run `npm run e2e` with a disposable local PostgreSQL server, Chromium, and test-only `AUTH_SECRET` and `CRON_SECRET`; include the Agent Studio Playwright suite. Record skips and failures.
- [ ] Review `docs/demo-release-notes.md`, the active AI provider, real-service and accessibility limitations, and the status of the planned load test.
- [ ] Check both hosted GitHub Actions workflows for the exact revision: the compiler workflow runs the strict mock evaluation; the release-verification workflow runs lint, typecheck, database-enabled regression, build, audits, and browser journeys. Review skipped tests and preserved diagnostics as well as the job status.

The compiler result is a mock-provider measurement on synthetic fixtures, not evidence of real-model hiring quality or fairness. Do not use a real company's database for fixture seeding or browser tests.
