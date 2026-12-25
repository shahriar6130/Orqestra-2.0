# Evals

- `compile/` Person B: agent compile accuracy
- `evidence/` and `bias/` Person C
- `results/` retains historical `<eval>-<date>.json` files. New runs use a dated timestamp and unique ID; repeated runs never replace an earlier result. The model card reads the newest evidence and bias result, plus the latest compiler run per provider, model and prompt. A historical compiler file can contain multiple separately labelled reports.

For an isolated run, pass `--out-dir=/absolute/path` to any runner. The compiler always writes a result; evidence writes only with `--write`; bias writes with `--write` or when its pass rule fails. Synthetic inputs and the mock provider are the safe default. The compiler compares database dry runs only when `COMPILE_EVAL_DATABASE_URL` is set to an explicitly prepared disposable fixture database.

For nonempty, repeatable compiler dry-run comparisons, create a new local database named `orqestra_eval...`, apply the project migrations, and set `COMPILE_EVAL_DATABASE_URL` to it. Run `npm run eval:compile:fixtures`; it refuses non-local, incorrectly named, or nonempty databases, and prints the exact `--at` timestamp to pass to `npm run eval:compile -- --provider=mock --check --at=<timestamp>`. Use the same timestamp for a real-provider run. Fixtures include matching and nonmatching records for each reference query, including pending leave at and beyond the two-day boundary. The database must be disposable and freshly migrated; this command does not clean up an existing installation.

The fixture integration test uses a separate empty local database named `orqestra_eval...`, via `COMPILE_FIXTURE_TEST_DATABASE_URL`. It runs in a rolled-back transaction and checks exact IDs against both reference and executor queries.
