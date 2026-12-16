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

- [ ] The ablation ran: every chosen provider and model, levels A to F, on the validated sample, with the noise measured first
  Proof: a readiness table in report.md (expected next to live: sample size and hash, prompt templates' hash, model versions, settings such as temperature, the scrubber's test passing, the fee so far) before the first scored run. Held equal across configurations: the same sample, the same template per class, the same model version and settings, the same scrubber. The noise: an A/A run (one configuration twice, per provider) gives the spread of accuracy and of labels. Measured per class, provider and level: accuracy against the validated labels, missed mandatory escalations, unnecessary escalations, calibration (for example the Brier score and a reliability table), label changes between adjacent levels, coverage at a confidence threshold, latency and fee per decision. The run files under `run/`.
- [ ] Per decision class a verdict: code, decision model (with its minimum sufficient level), reasoning agent, or "can't decide", by rules written in the plan before the first scored run
  Proof: the rules in the item's plan, dated before the run files. The planned defaults, which the plan may sharpen but not loosen after seeing data: a class qualifies for a decision model only with zero missed mandatory escalations on the sample, at least 90% accuracy on the cases taken at the chosen threshold, at least 30% coverage, and a margin over the A/A spread; its minimum sufficient level is the lowest level not worse than F by more than the A/A spread; too few cases or overlapping spreads give "can't decide". A class whose answer follows from structured state is "code", with the rule, for 0094. The deciding finding: the table of verdicts, each cell pointing to its run files.
- [ ] The estimate of what it would save: reasoning-agent invocations and tokens per week now taken by each class recommended for a model, against the model's cost
  Proof: the counts from the inventory and agent-call costs from braid's trace (`src/trace`), with the commands in the log; marked `inferred:` where it extrapolates.
- [ ] The recommendation: which classes deserve a build braid, the context each needs (mandatory and optional parts), what a first build braid would hold, and what stays open
  Proof: report.md; each claim points to the verdict table or a source.
- [ ] Every external call is in the sent manifest, and only to providers named in the PM's answer
  Proof: the sent manifest under `run/`, with the totals of calls, tokens and fees per provider.
- [ ] Research items only: `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as unchanged (a report-only spike).
- [ ] The PR changes only `braids/`, so its check is `braid check --changed <base>` and the link check, not the gate; the harness tests ran
  Proof: the check's output and the `node --test` output with counts in report.md's Verified section.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
