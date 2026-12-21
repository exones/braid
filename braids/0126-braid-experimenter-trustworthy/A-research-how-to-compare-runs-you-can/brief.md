---
id: '0126/A'
title: "Research: how to compare runs you can trust (2026)"
status: To Do
labels: ["kind:spike", "tier:M"]
dependencies: []
order: 10
---

## Goal

The question: **what makes a comparative performance or equivalence measurement trustworthy, as of 2026, when an agent runs it on one developer machine or a shared test environment with few runs?** Time box: 3 hours. The decision it feeds: the rule list of the `braid-experimenter` skill (0126/B), and which of the user's six rules (the braid's Goal) to keep as they are, sharpen or extend.

Expected size: `report.md` and `sources.md`, no code.

Sub-questions, at least:
1. Benchmarking methodology: warm-up, interleaving or alternating runs (A B A B) against drift, how many runs, what to hold equal (data, state, caches, machine, build flags, power and thermal state).
2. Statistics for small run counts: run-to-run noise measured first, effect size against noise, medians and spread versus means, simple tests or bootstrap intervals that fit 3 to 10 runs, when to say "can't decide".
3. Noise control: a quiet machine (what to check before and during: CPU load, other processes, CI neighbours, containers), and how to report it.
4. Equivalence checks ("are the outputs identical"): proving the check compared something (counts, a known-bad case), settling of writes and eventual consistency, two matching reads, ordering and float tolerance.
5. Memory measurement specifically (peak versus resident, GC timing), since the first real case was memory.
6. Reproducibility record: what to write down so someone else can repeat it.

Method: [braid-researcher](../../../.agents/skills/braid-researcher/SKILL.md). Look at about 10 to 20 sources: primary methodology sources (papers on benchmarking rigor, the docs of established harnesses such as JMH, hyperfine, pyperf, BenchmarkDotNet, Criterion), and at least two critical write-ups; read each one rather than its title, record each in `sources.md` in this folder in the braid-researcher source line format, and cite source ids (`[S1]`) in `report.md`.

## Start here

- The braid's brief (`braid view 0126`): the user's six rules and what the skill is for.
- [lessons-client-a.md](../lessons-client-a.md): 19 field lessons from real measurement work. Treat them as a source: for each, say whether the literature agrees, sharpens or contradicts it, and fold them into Proposed rules citing `[L<n>]`.
- `.agents/skills/braid-researcher/SKILL.md`: the method and the report shape.
- `.agents/skills/braid-worker/SKILL.md`, "Evidence": what the general rule already says (readiness tables, a check can be wrong), so the report proposes only what goes beyond it.

## Change

- `braids/0126-*/A-*/report.md`: the researcher's Report shape, plus `## Verified` and `## Assumed or not checked`, and a section **Proposed rules**: each a short imperative rule with its source ids, marked as one of the user's six (kept, sharpened) or new, and a proposed result shape (verdict faster / slower / same / can't decide, with numbers).
- `braids/0126-*/A-*/sources.md`.

## Already decided

- The user's six rules stay; the research may sharpen them, not drop them.
- No skill file, no docs edit in this strand: the output is the report (spike output is a report).

## Out of scope

- Writing the skill; tooling choices for a project.

## Plan

1. Frame (decision, sub-questions, candidate answers, assumptions) at the top of report.md before searching.
2. Read primary sources: benchmarking-rigor papers (Kalibera and Jones; Georges et al.; Mytkowicz et al.; Barrett et al.; Laaber et al. on cloud noise), harness docs (JMH, hyperfine, pyperf, BenchmarkDotNet, Criterion), memory-measurement docs; at least two critical write-ups. Record each in sources.md as read.
3. Check each of the 19 field lessons against the literature (agrees, sharpens, contradicts), in a table in report.md.
4. Write Proposed rules (each citing `[S<n>]`, `[L<n>]` or a user rule) and a result shape; Verified and Assumed sections; run the worker gate.

No experiment runs: the question is answerable from sources, and the brief asks for no code.

## Completion

- [x] report.md answers the question with each sub-question addressed and a Proposed rules section, each rule citing source ids
  Proof: report.md in the PR; every rule line carries at least one `[S<n>]` or names one of the user's rules.
- [x] Research items only: `sources.md` in the item folder (per source: id, link, version, access date, how it was read (whole, part, search result only), what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
