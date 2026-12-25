# AI showcase and evaluation limits

The approved showcase uses `AI_PROVIDER=mock`, a deterministic, keyword-driven provider. It is not a language model and its output must not be described as a real-model capability, accuracy result, or fairness result. The seeded hiring evidence is a stored example, labelled `fixture:demo`; it is not the output of a live model. Human staff review evidence and decide hiring and agent publication.

For a local rehearsal, use the isolated demo setup described in the README and configure the mock provider. Saved AI settings and setup choices can override `AI_PROVIDER=mock` in the environment. Open Agent Studio and the model card and confirm the active provider before using suggested examples. If the separately seeded hiring fixture is present, identify the stored demo example before showing the evidence review; the standard demo-company seed does not by itself guarantee that fixture. Show the model card and the limitations below. If a real provider is down, do not imply that the app silently switched providers: explicitly configure mock before using this rehearsal. Keep real candidate data out of demonstrations.

## Recorded synthetic checks, 15 Dec 2026

These are historical runs of the built-in mock with the prompts then in use and synthetic evaluation data, not real-model measurements. Later compiler results are labelled by date, provider and prompt on the model card and in the [showcase notes](../demo-release-notes.md).

| Check | Result | Interpretation |
|---|---:|---|
| Compiler valid specs | 24/30 (80%) | Below the 90% target; semantic match was 24/30 and safe rejection was 15/15. |
| Compiler dry-run equivalence | Not measured in this run | The run did not use a database. The earlier dated result includes a separate seeded-database comparison. |
| Evidence quote precision | 24/24 (100%) | The mock copies source text by design. |
| Evidence agreement | 62.8% | Against designed labels, below the 85% target; it is not agreement with human reviewers. |
| Bias pair agreement | 120/120 (100%) | The deterministic mock passes by construction; this does not establish fairness. |

Commands: `AI_PROVIDER=mock npx tsx evals/compile/run.ts --out-dir=/private/tmp/orqestra-evals`, `AI_PROVIDER=mock npx tsx evals/evidence/run.ts`, and `AI_PROVIDER=mock npx tsx evals/bias/run.ts`. The compiler's `--check` option exits nonzero when any threshold is not met or not measured; the evidence command's exit status specifically checks that no unfound quote is shown as sourced, rather than asserting all evaluation targets. Use a new disposable results directory when reproducing a run. See `evals/README.md` for writing retained results.

The retained outputs from these checks are the [compiler](../../evals/results/compile-2026-12-15T13-47-20-401Z-ceaaad6f-7ba2-482c-a336-2a1e20d598e4.json), [evidence](../../evals/results/evidence-2026-12-15T13-47-21-357Z-0cd36ee6-f992-4659-9339-eb1a11c62889.json) and [bias](../../evals/results/bias-2026-12-15T13-47-19-873Z-687d88ee-9106-43b9-82bf-4255236488de.json) artifacts.

All 180 evidence-label rows still need two independent human marks. No current production model has been selected or evaluated for the evidence and bias tasks. A historical local Qwen compiler evaluation exists in `docs/results/compile.md`; it is an earlier experiment, not a current production-model result. Real-provider outages, commercial-provider behavior and an independently witnessed full rehearsal are not established by the mock checks.
