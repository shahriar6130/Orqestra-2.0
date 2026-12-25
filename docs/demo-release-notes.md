# Showcase notes and known limits

As of 23 December 2026, this is a showcase assessment, not a production-readiness claim. Run the showcase with the mock AI explicitly configured and confirm the active provider on the model card and Agent Studio. A recruiter makes hiring decisions; the optional Best evidence first view orders applicants using evidence checks, AI interview assessments and interviewer scorecards, so model output can affect that order.

On 26 December, synthetic Ollama `qwen3.5:9b` agent, hiring-evidence and Orqi browser journeys passed on disposable PostgreSQL after targeted latency changes. The evidence action took about 36 seconds and a company-overview chat response about 33 seconds; an earlier chat run took about four minutes under different test load. These examples do not establish model quality or fairness, and timings vary. For a live showcase, rehearse first and have a clearly labelled mock or prepared example available.

- The 22 December mock compiler run (`compile-agent-v3`) measured 93.33% valid specs on its dataset. A separate historical local Ollama `qwen3.5:9b` run measured 100%. Neither number establishes current production performance or fairness.
- The evidence and bias results are mock-only. The 15 December mock evidence agreement was 62.8% against designed labels, not independent human marks. All 180 evidence rows still need two independent human markers, and real-model evidence and bias runs remain outstanding. The mock bias result passes by construction.
- The final Node 24 image met the k6 thresholds locally with a one-CPU/2-GiB app container: check-in p95 was 402.88 ms and browsing p95 329.07 ms. PostgreSQL was not limited to the reference small-instance size, and an independent run with a separate generator remains outstanding. See [scale test](scale.md).
- A candidate correction-request workflow has not been specified or built. Deletion retries depend on the scheduler and the original storage mount.
- Interview rescheduling, cancellation, automatic reminders and per-round scorecards remain unsupported. Email service acceptance does not prove delivery, and retries can duplicate a message.
- Commercial OIDC, production email, public HTTPS webhook delivery and independent clean-machine deployment remain unverified. A synthetic webhook status in the UI does not verify the delivery worker.
- Automated keyboard and axe checks of six showcase routes at desktop and mobile widths passed on 24 December, including the Agent Studio label fix; these are not a full WCAG, screen-reader or native Bangla-speaker review. See [accessibility audit](aud013-accessibility-audit.md).
- Session revocation is checked against the database on every authenticated request; latency depends on the database connection.
- The 24 December Prisma/mysql2 audit finding (GHSA-f763-mv98-7rv9) was addressed with a scoped override to patched mysql2 3.25.0; full and production npm audits then reported zero vulnerabilities. The override departs from Prisma 7.10.1's exact pin. PostgreSQL migrations, regression tests and a Node 22 container passed; Prisma Studio's MySQL path was not tested. Reassess the override when Prisma updates its pin.

Detailed results and historical limitations: [showcase readiness](showcase-readiness-2026-12-15.md). Current task status: [two-day plan](2-day-finish-plan.md).
