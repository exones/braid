# 0168 report: Spike: decision models for cheap semantic judgements

**Answer: not now.** No inventoried decision class qualifies for a discriminative decision model on braid's own history, so no build braid is recommended. Measured on one provider, Gemini Decisions `gemini-decision-2` (paid tier), the only one the user chose, over a 122-case sample at context levels A to F. The verdict rules were committed before any call.

- **Reasoning agent:** stop-case classification.
- **Can't decide:** route (PM answers or forwards to the user), option pick, plan approval and reversibility. Each fails at least one rule within the noise, or has a sample with only one label.
- **Code (for 0094):** six rule-bound classes: decide-or-ask given the key, merge handover, housekeeping, design-choice routing, starting the next item, and merging a strand.
- **Can't decide, no labelled history:** two classes, overlap between braids and whether more investigation is needed.

The full table, with evidence and run files per class: [0168/B's report](B-context-ablation-and-the-recommendation/report.md). The inventory and the harness: [0168/A's report](A-decision-inventory-and-the-evaluation/report.md).

**The finding worth acting on** (after the data, so a finding, not a verdict): in stop case and plan, and in route at levels E and F, every case counted as a miss was answered right. The model decided on its own a case that the policy says must reach the user. "Must this reach the user?" follows from facts: a merge into `main`, a plan the user designed, a key the preset says always ask. That gate belongs in code (0094). A small pre-registered follow-up spike could test the gate together with the model on fresh cases (stop case at C, option pick at D); it is proposed, not planned, as the PM decided.

**What it cost and sent:**
- **Calls:** 2,204, all to Gemini, 0.60 USD of the user's 10 USD cap. Each call is in a sent manifest under `B-context-ablation-and-the-recommendation/run/`, the one refused call included.
- **What was sent:** scrubbed records only. No secret left the machine.

The labels are 0168/A's worker's, not a human's. The user confirmed 15 representative cases, the 2 disagreements among them (tall-helmet-8nt5).

No box is left open.

Decisions: the user's answers: plan approved by the PM with binding notes (happy-forest-r5nk); providers and cap, A. both providers, 10 USD (warm-kitten-ohq1); labels as listed (tall-helmet-8nt5); Gemini only, no comparison (muddy-robot-o1i4); key given in the worker's secret card (tiny-robot-zwcw, busy-violin-qxzm). Own: 0168/A labels by rule from the record with the worker's validated label beside it, and a local naive-Bayes baseline instead of installing a local LLM; 0168/B narrows the plan to one provider before any data (`braid decisions 0168`).
For later items: leftovers 2026-12-16-o43n (pre-registered follow-up spike: stop case "model, then a key-based gate", option pick "code gate, then model", with this spike's limits; it replaces 2026-12-16-6xr4), 2026-12-16-lutd (the mandatory "must reach the user" gate and the six code classes, for 0094), 2026-12-16-i3pr (per-option descriptions and a "cheap to reverse" field in request records), 2026-12-16-4p9m (record whether two braids actually conflicted, for class 10).
Needs the user: none.

## Impact

- components: none in the product; the experimental harness lives only in 0168/A's folder (not in `package.json` or `dist/`).
- data: 2,204 calls of scrubbed braid records (requests, briefs, logs, reports) to Gemini Decisions, paid tier, under the user's answer yellow-lemon-jdfg; listed per call in 0168/B's sent manifests. Nothing else left the machine.
- docs: none; what the user decides from this report goes to `docs/decisions.md` and `docs/roadmap.md` in a later braid.
- follow-ups: code candidates to 0094's owner (leftover 2026-12-16-lutd); the follow-up spike stays a proposal (leftover 2026-12-16-o43n); class 10 data (leftover 2026-12-16-4p9m).

## Verified

- Every inventoried class has a verdict: 0168/B report "Verdict per decision class" lists all 13 classes of 0168/A's `inventory.md`, each citing `run/summary.md`; re-run of `run/analyze.mjs` reproduces it (review https://github.com/exones/braid/pull/595#issuecomment-7768879097).
- Every external call in a sent manifest, Gemini only: `B-context-ablation-and-the-recommendation/run/sent-totals.txt` (2,204 entries), `run/smoke-1-failed/sent-manifest.json` for the refused call; the reviewers checked every entry names only gemini-decisions.
- No secret left: the scrubber's planted-secrets test passes and fails on a known bad case (0168/A report, Verified); harness tests 22/22 (`node --test` in 0168/A's `harness/`, 2026-12-16, at the braid branch tip).
- No product behaviour changed: `git diff --name-only origin/main...HEAD` on the braid branch lists only `braids/` paths (78 files).
- Noise: A/A spread 0 over three passes (`run/identical.txt`: 4 of 1,464 pairs differ, by at most 6.7e-9).

## Assumed or not checked

- inferred: the "about 1,600 times fewer tokens" scale (0168/B, "What it would save"); cache reads are billed far below input.
- assumed: the refused first call was not billed; Google's invoice was not checked.
- not checked: a second provider; Gemini's determinism across days or model updates; the labels beyond the 15 user-confirmed cases; re-running the probe and reconstruction scripts from the record (their frozen contexts are in git-ignored `temp/`).
