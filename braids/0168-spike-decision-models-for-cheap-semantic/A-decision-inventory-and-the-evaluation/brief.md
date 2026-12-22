---
id: '0168/A'
title: "Decision inventory and the evaluation harness"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: []
order: 10
---
## Goal

The groundwork for 0168's question (can discriminative decision models take braid's cheap semantic judgements without waking a reasoning agent?): what decisions agents make today and which have labelled history, whether the two named providers exist, a hand-validated sample, and a small offline evaluation CLI that rebuilds each decision's context as it was at decision time. It sends nothing to an external model provider; 0168/B runs the ablation on it. Time box: one working day.

Read the braid's brief first (`../brief.md`, especially "Already decided") and the user's idea in [../background.md](../background.md).

Expected size: about 800 to 1200 lines of plain Node.js in `harness/` in this folder, plus `inventory.md`, `sources.md` and the report.

For the research parts (step 2 below): look at the providers' own pages (product, API reference, pricing, data-use terms), at least 8 sources; read each one rather than its title, record each in `sources.md` in this folder in the [braid-researcher](../../../.agents/skills/braid-researcher/SKILL.md) source line format, and cite source ids (`[S1]`) for claims in `report.md`. You may launch one braid-researcher subagent for the provider question instead of doing it yourself.

## Start here

- `origin/braid-requests`: `requests/*.json` (about 425: `kind`, `text`, `context`, `options`, `key`, `by`, `to`, and `events` with `opened`, `forwarded` (the PM's recommendation text), `answered` (by user, pm or coordinator, with `text` and, for the PM, `reason`), `withdrawn`) and `lifecycle/*.json` (starts and accepts). The richest labelled history.
- `src/braids/requests.ts` and `src/commands/requests.ts`: the record format and `braid answer --from pm --reason`, `braid forward`.
- `.agents/skills/braid/references/stop-cases.md`, `src/braids/presets.ts`, `src/braids/autonomy.ts`: the stop cases and the presets (careful, steady, free) and the `## Autonomy` exception lines: the governing policy (context level C).
- `braids/*/log-*.md` and `src/braids/decided.ts`: `Decided:` entries (an agent's own stop-case decision with its reason), and `braid decisions <n>`.
- `origin/pm/autonomous-dev-machine`: the programme's plan file (rows, order, dependencies): the programme state (context level D), with its git history for the state at a given time.
- `src/trace/` (`collect-t3.ts`, `threads.ts`, `metrics*.ts`, `~/.braid/trace.json` and its database): agent calls with tokens and cost, for the estimate of what a decision costs a reasoning agent today; and T3 thread messages, if the inventory needs them.
- The [braid-experimenter](../../../.agents/skills/braid-experimenter/SKILL.md) skill: this item is labelled `experiment`.

## Change

1. **Inventory** (`inventory.md` in this folder). Each decision class braid agents make today (start from the idea's six use cases; add any the records show), with: who decides now (code, coordinator, PM, user), how often (counted from the records, with the command), what labelled history exists and where (PM answers with `--reason`, forwards, the user's answers, `Decided:` entries), the answer space (fixed options, a yes/no predicate, free text), and a first call: code, decision model or reasoning agent, and why. A decision whose answer follows from structured state (a rule, a field, a CI result) is marked "code" with the rule, for 0094.
2. **Providers.** Do "TypeSafe Jev" and "Gemini Decisions" exist? For each: what it is, its API (does it return calibrated probabilities or logprobs for a fixed label set?), prices, data terms (training on API data, retention, a no-training setting). If one doesn't exist, say so and propose the nearest real ones (for example LLM APIs with constrained output and logprobs, hosted classifier or reranker APIs, small local models): 2 to 4 candidates in all, one of them runnable locally.
3. **The sample.** From the labelled history, a stratified sample over the classes worth testing (aim at 80 to 150 decisions; at least 15 per class that 0168/B will test, or say why fewer), each with the recorded decision and your own validated label: you read the case and judge whether the recorded answer was right, using the policy of that time; where you disagree with the record, or can't tell, mark it and say why. Mandatory escalations (cases the policy says must reach the user) are flagged per case. Store it as JSON in `harness/data/` with each case's source (request code, log file and line).
4. **The harness** (`harness/`, plain Node.js ESM for the Node in `package.json` `engines`, no npm dependencies, not in `package.json`, `tsconfig` or `dist/`; run as `node harness/cli.mjs ...`):
   - a context builder for the levels A to F of the idea (A request only; B + task objectives (the item's brief Goal); C + autonomy policy (preset and exception lines, stop cases); D + programme state (plan file); E + historical decisions (earlier requests and answers, `Decided:` entries); F + repository evidence (the PR diff or files named)), each rebuilt **as at decision time**: only records and commits dated before the decision's timestamp (git history of the brief, the plan file and the repo at that time). Each built context records its parts, their provenance (file, commit, record) and token count, and names mandatory parts that are missing as missing (unavailable, unknown or irrelevant), never silently dropped;
   - a scrubber that removes secrets, tokens and credentials (and local paths, user and host names) from every context before it could be sent, with a test on planted fake secrets;
   - a provider abstraction (one interface: a decision spec and a context in, a label with probabilities, the model version, tokens, latency and cost out) with a fake provider (deterministic, for tests) and, if one of step 2's candidates runs locally, its adapter; adapters for external providers may be written but are not called;
   - a run command that writes one JSONL record per decision and configuration (model version, context composition and provenance, policy version, tokens, probabilities, latency, cost, the validated label) and a sent manifest, and a score command (accuracy, missed mandatory escalations, unnecessary escalations, a calibration measure, stability across levels, coverage at a threshold, cost);
   - tests with `node --test` on the builder's leakage rule (a case whose later answer exists is built without it), the scrubber and the scorer.
5. **A dry run** with the fake provider over the whole sample, levels A to F, to show the pipeline end to end, and a run with the local model if there is one.
6. **The proposal for 0168/B**, in `report.md` under "Needs the user": which providers and models to run, the estimated calls, tokens and fees (a cap), which keys the user must provide and how (the host's secret mechanism), and which no-training setting each needs.

## Already decided

- Everything under the braid's "Already decided" (`../brief.md`), above all: **nothing is sent to an external model provider in this strand**; no change outside this folder; no `src/`, `package.json` or skill change; credentials only through the host's secret mechanism.
- The user allowed (request yellow-lemon-jdfg) sending records, thread messages and PR diffs to external providers in 0168/B, scrubbed; the scrubber is built here so 0168/B can rely on it.
- The ground truth is your validated label, not the recorded answer: historical decisions are not necessarily right.
- The validated labels are yours, not a human's (the PM's note on happy-forest-r5nk): report.md says so, and lists, under "Needs the user", the disagreements and about 15 representative cases (each with its source, the recorded answer, your label and one line why) for the coordinator's one decision request, so the user can validate them before 0168/B's verdict counts. The provider proposal goes to the user too.

## Out of scope

- Calling any external model provider, or asking for keys yourself (0168/B, after the PM's answer).
- Recommending which classes deserve a build (0168/B).

## Completion

- [x] `inventory.md` lists every decision class with who decides now, its count from the records, its labelled history, its answer space and a first call (code, decision model, reasoning agent) with why
  Proof: the counting commands and their output in the log; each count reproducible from `origin/braid-requests` and `braids/`.
- [x] The provider check says for each named provider whether it exists, and gives 2 to 4 real candidates with API, probability output, prices and data terms, cited
  Proof: `sources.md` with each source read; report.md cites source ids.
- [x] A validated sample of 80 to 150 decisions (or fewer with the reason) in `harness/data/`, each with its source, recorded answer, validated label, the disagreements marked and mandatory escalations flagged
  Proof: the sample file in the PR; report.md gives counts per class, per label and the disagreement rate.
- [x] The harness builds A to F contexts as at decision time, scrubs them, runs a provider and scores the run
  Proof: `node --test harness/` passes, with a leakage test that fails when the builder reads a record dated after the decision, and a scrubber test that fails when a planted fake token survives; the fake-provider dry run's JSONL and score output under `run/`, with token counts per level.
- [x] Nothing was sent to an external provider
  Proof: the dry run's sent manifest lists only the fake (and a local) provider.
- [x] Research items only: `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as unchanged (the strand touches only its own folder).
- [x] The PR changes only `braids/`, so its check is `braid check --changed <base>` and the link check, not the gate; the harness tests ran
  Proof: the check's output and the `node --test harness/` output with counts in report.md's Verified section (CI runs only the light braids check on such a PR, so running the harness tests is the worker's).
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections, and the proposal for 0168/B under "Needs the user"
  Proof: report.md in the PR.

## Plan

Counts from the records (scripts in harness/), provider facts by one researcher subagent (sources.md), a sample of about 120 cases over five classes with my labels, and the harness in plain Node (context builder A to F from git history, scrubber, fake and local providers, scorer, tests), then a dry run over the sample. Written after the coding began; the log's Plan entry has the detail.
