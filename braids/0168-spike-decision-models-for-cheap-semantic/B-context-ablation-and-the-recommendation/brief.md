---
id: '0168/B'
title: "Context ablation and the recommendation"
status: To Do
labels: ["kind:spike", "tier:M", "experiment", "ask:dependency", "ask:outward"]
dependencies: ['0168/A']
order: 20
---
## Goal

The spike's answer: on the validated sample from 0168/A, run the context ablation A to F across the chosen decision-model providers and say which decision classes, if any, deserve a build braid, with the minimum sufficient context per class, measured; and which are better done by code or left to a reasoning agent. Time box: one working day of runs and writing.

Read the braid's brief first (`../brief.md`, especially "Already decided"), the user's idea in [../background.md](../background.md), and 0168/A's `inventory.md`, `report.md` and `harness/` (on the braid branch once 0168/A merged).

Expected size: the report, run files under `run/`, and small harness changes (adapters) in 0168/A's `harness/`.

## Start here

- `../A-decision-inventory-and-the-evaluation/report.md`: the inventory, the provider check, the sample and the proposal the PM or the user answered (the answer is in the braid's log); which providers, models, fee cap and keys.
- `../A-decision-inventory-and-the-evaluation/harness/`: the context builder, scrubber, providers, run and score commands.
- The [braid-experimenter](../../../.agents/skills/braid-experimenter/SKILL.md) skill: this item is labelled `experiment`.

## Change

- Adapters for the chosen providers in 0168/A's `harness/`, if not already there, with their no-training settings on; keys read from the environment the host's secret mechanism provides, never written anywhere.
- The runs, under `run/` in this folder: JSONL per run, the score output, the sent manifest.
- `report.md`: the recommendation.

## Already decided

- Everything under the braid's "Already decided" (`../brief.md`), above all the user's answer on request yellow-lemon-jdfg ("B. Also threads and diffs"): records, thread messages and PR diffs may go to the providers the PM's answer on 0168/A's proposal names, scrubbed of secrets, tokens and credentials, under no-training terms where they exist, each call in the sent manifest. Nothing goes to a provider not named there.
- The fee cap is the one in that answer; stop and ask (through the coordinator) before passing it.
- The ground truth is 0168/A's validated label.
- Those labels are 0168/A's worker's, not a human's; report.md says so, and says which the user validated (the answer on 0168/A's validation request, in the braid's log) and how the verdicts change if only user-validated cases count.
- Starts only after the Claude weekly reset (2026-12-17 07:00) unless `braid limits` shows over 12% left (the PM's note on happy-forest-r5nk); the providers and fee cap are the user's answer on 0168/A's proposal.

## Out of scope

- Building any of it into braid, shadow mode, any change outside this braid's folder.
- Tuning prompts per case to win: one prompt template per decision class, written before the runs.

## Completion

- [x] The ablation ran: every chosen provider and model, levels A to F, on the validated sample, with the noise measured first
  Proof: a readiness table in report.md (expected next to live: sample size and hash, prompt templates' hash, model versions, settings such as temperature, the scrubber's test passing, the fee so far) before the first scored run. Held equal across configurations: the same sample, the same template per class, the same model version and settings, the same scrubber. The noise: an A/A run (one configuration twice, per provider) gives the spread of accuracy and of labels. Measured per class, provider and level: accuracy against the validated labels, missed mandatory escalations, unnecessary escalations, calibration (for example the Brier score and a reliability table), label changes between adjacent levels, coverage at a confidence threshold, latency and fee per decision. The run files under `run/`.
- [x] Per decision class a verdict: code, decision model (with its minimum sufficient level), reasoning agent, or "can't decide", by rules written in the plan before the first scored run
  Proof: the rules in the item's plan, dated before the run files. The planned defaults, which the plan may sharpen but not loosen after seeing data: a class qualifies for a decision model only with zero missed mandatory escalations on the sample, at least 90% accuracy on the cases taken at the chosen threshold, at least 30% coverage, and a margin over the A/A spread; its minimum sufficient level is the lowest level not worse than F by more than the A/A spread; too few cases or overlapping spreads give "can't decide". A class whose answer follows from structured state is "code", with the rule, for 0094. The deciding finding: the table of verdicts, each cell pointing to its run files.
- [x] The estimate of what it would save: reasoning-agent invocations and tokens per week now taken by each class recommended for a model, against the model's cost
  Proof: the counts from the inventory and agent-call costs from braid's trace (`src/trace`), with the commands in the log; marked `inferred:` where it extrapolates.
- [x] The recommendation: which classes deserve a build braid, the context each needs (mandatory and optional parts), what a first build braid would hold, and what stays open
  Proof: report.md; each claim points to the verdict table or a source.
- [x] Every external call is in the sent manifest, and only to providers named in the PM's answer
  Proof: the sent manifest under `run/`, with the totals of calls, tokens and fees per provider.
- [x] Research items only: `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as unchanged (a report-only spike).
- [x] The PR changes only `braids/`, so its check is `braid check --changed <base>` and the link check, not the gate; the harness tests ran
  Proof: the check's output and the `node --test` output with counts in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Written 2026-12-16 before any external call or scored run (the log's `Plan:` entry has the time). Narrowed the same day, still before any external call or data, to one provider: the user's answer on muddy-robot-o1i4 ("For now, Gemini only. ... I don't compare them, I just want to test the idea."). TypeSafe Jev is not run and nothing compares providers; the rules below are unchanged except that they apply to the one provider.

**Inputs, frozen.** One file of scrubbed contexts, built once by `harness/cli.mjs contexts` and read by every pass, so every pass sees byte-identical input: 122 cases x 6 levels = 732 contexts, 1,625,535 estimated tokens, 30 contexts incomplete (a mandatory part unavailable; never decided automatically). The file holds record text and stays in the Git-ignored `temp/`; its sha256 goes into each pass's sent manifest. The prompt template per class is `harness/lib/classes.mjs` (question, criteria, labels), unchanged from 0168/A. The scrubber is 0168/A's, unchanged: its over-redaction is measured (`run/redactions.txt`), not fixed, since loosening a secret rule is the riskier side.

**Harness additions** (0168/A's `harness/`): `contexts` (freeze), `pass` (one pass over the frozen contexts in a seeded random order, a fee ledger checked before every call that stops the pass before the cap, retries only on 429 and 5xx, HTTP errors that never carry the key, and only `gemini-decisions` allowed as an external provider: the TypeSafe adapter stays in the code, unused, and `pass` refuses it), `aa` (the A/A comparison); tests for each.

**Runs.** Provider: Gemini Decisions `gemini-decision-2` on a paid-tier key only (the free tier trains on data). First a smoke call (one context, not scored) to check the response parses and the billed tokens come back. Then three full passes (P1 to P3, all 732 contexts each, seeds 201, 202, 203), each in its own seeded random order recorded in the manifest. Settings: the API defaults (no temperature or sampling setting is documented; none sent). Expected fees (inferred from the published price of 0.10 USD per 1M input tokens): about 0.16 USD per pass, about 0.5 USD in all; the ledger stops the run before 5 USD (the user's cap is 10 USD in all); reaching it stops the run and goes to the coordinator.

**The noise.** A/A = the three passes against each other. Per class: the A/A accuracy spread is the largest |accuracy difference| between any two passes at any level; the label agreement between passes is reported too. A deterministic provider gives a spread of 0; then the spread used below is the floor of one case (1/n of the class), so a one-case difference never decides.

**Measured per class and level** (median over the three passes and the range): accuracy against the validated labels, missed mandatory escalations (decided automatically although the case must reach the user), unnecessary escalations, Brier score and ECE with a reliability table, label changes between adjacent levels, coverage and accuracy when automatic at tau 0.8, billed tokens, latency and fee per decision. Baseline: the majority label of the class on the sample.

**Verdict rules, fixed now; the defaults of the brief sharpened, not loosened.** For a testable class (route R, option O, stop case S, plan P, reversibility V), a level L qualifies when, at tau 0.8:
1. missed mandatory escalations are 0 in every one of the three passes;
2. accuracy when automatic is at least 90 % (median) and at least 90 % minus the A/A spread in every pass;
3. coverage is at least 30 % (median);
4. overall accuracy (median) beats the class's majority baseline by more than the A/A spread;
5. accuracy (median) at L is not below accuracy at F minus the A/A spread.

The class's minimum sufficient level is the lowest qualifying level. The verdict: **decision model** when a level qualifies (that level named); **can't decide** when the class has fewer than 15 scoreable cases, has only one label in the sample (V), or when no level qualifies but some level fails a rule only by an amount within the A/A spread (or rule 1 fails in some passes and not others); **reasoning agent** when no level qualifies and every failure is outside the spread. tau stays 0.8 for the verdict; 0.7 and 0.9 are reported only as sensitivity. The untestable inventory classes: **code** for the six rule-bound ones (merge handover, housekeeping, UI routing, decide-or-ask given the key, start next, strand merge), each with its rule, for 0094; **can't decide** for the two without labelled history (overlap, more investigation).

**User-validated cases only.** The labels are the 0168/A worker's; the user confirmed the 15 listed cases and the 2 disagreements (tall-helmet-8nt5). Fewer than 15 such cases per class means no verdict can rest on them alone; the report gives the model's accuracy on them and says whether any verdict would change if they disagreed.

**Savings estimate.** Per class recommended for a model: its weekly count from 0168/A's inventory and the PM-wake cost from `run/trace-cost.txt` (0168/A), against the model's measured fee per decision; `inferred:` where it extrapolates.

**Readiness (expected; live filled in in report.md before the first scored pass).**

| Fact | Expected |
| --- | --- |
| sample | `harness/data/sample.json` sha256 247afd8f6037308b…, 122 cases, requests ref d43b83ab |
| contexts | 732, sha256 c90a9ade1f48caa0…, built from braid-requests 7f890267, main bd9f30f5, pm plan ea5cdc61 |
| templates | `harness/lib/classes.mjs` sha256 5e51b812abbb6826… |
| scrubber | `harness/lib/scrub.mjs` sha256 2d56b88fb6106c56…, its tests pass |
| model | gemini-decision-2 (paid tier), as its answer names it |
| settings | API defaults, nothing sent; tau 0.8 |
| fee so far | 0 USD |
| runtime | Node 26.13.0, this machine, one pass at a time, concurrency 4 |
