---
id: '0090'
title: "Agents keep a running log and back their claims"
status: Outline
labels: []
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, row P41, from the user (2026-11-30). Runs first when the programme resumes. Skill changes only (braid-worker, the braid skill and its references for coordinators, braid-reviewer, braid-researcher, braid-pm, the brief template); under AGENTS.md the user merges them.

Two problems, one braid:

1. **Logs lose the breadcrumbs.** The user: "almost no one writes to the files called log ... some path leads to nowhere. And this information, basically the breadcrumbs, are not saved anywhere and what comes to report is just a small recap of what worked." 124 of 313 agento logs have 3 lines or fewer; the skills only say "Log decisions and findings with the commit they explain".
2. **Claims that are assumptions.** The user: "many times I saw agents claim something and then after further investigation ... it appears to be just assumption", for example a test Mongo claimed on disk that ran in memory. Evidence matters not only before the work (P12) but "when agents are trying to prove something or to measure or to compare ... and of course the same goes for testing and making sure something works".

What changes:

- **The log rule:** log what you would tell the team at tomorrow's stand-up (the user's framing): labelled entries `Plan:`, `Measured:`, `Tried:`, `Found:`, `Fixed:`, `Decided:`, `checkpoint`, one event and one short paragraph each, and a never-log list.
- **Committing the log:** written as it happens (`braid log` already stages without committing), committed with the next real commit, committed alone and locally (no push, no CI run) before a command that discards changes, at a checkpoint or about an hour after the last commit; pushed with the next real push. Experiment scripts kept in the item's `run/` folder; experiments run in a separate checkout.
- **The evidence rule:** every claim about state is measured (command and output in the log) or marked `assumed:`/`inferred:`; a measured claim is never overruled without a new measurement; the setup is checked and fingerprinted before proving, measuring or comparing, in a readiness table (expected next to live) before each run; a check can be wrong too; the report has a Verified section and an Assumed / not checked section.
- **Done, and how it is proved, decided at planning:** every braid's and strand's definition of done (its Completion boxes) says, per box, how it will be proved, with the proof designed up front: for a comparison, what is held equal (same data and size, same starting database state, same machine and load, same build settings, the same number of runs) and what is measured; for "it works", which run on which setup shows it and what result would fail it. The user sees and approves the proof design with the plan; the worker follows it, and a change to it is a plan change. Proportionate, not ceremony: for simple code the proof is the tests and non-regression passing, said in one line; the full design is for comparisons, measurements, setups and anything the gate can't show.
- **Who checks what, by stage:** worker, reviewer, coordinator acceptance, PM live check, researcher.

The full rule texts as drafted, the examples, the evidence for each (everix's Explain braid, everix initiatives, the SFIL v5 slips, outside research) and where each line goes in the skills are in [background.md](background.md). Closes inbox ideas 2026-11-18-bvcs (workers say how they verified) and 2026-11-19-ha6j (the report says where the proof is); 2026-11-19-q6jw (evidence folder) stays with P12. Checks done by code are 0091 (P42).

This is an outline: its coordinator plans it fully when its turn comes, starting from background.md.

## Working at the end

A worker's log on a long experiment reads as a run of plans, results, dead ends and causes, with nothing routine in it; its report separates what was verified, with a pointer to the log line or `run/` file, from what was assumed; a reviewer or the PM can rerun a verified claim from that pointer; and no setup or perf claim reaches the user without the fingerprint of the setup it was measured on.
