---
id: '0173/C'
title: "The PM and coordinators act on the programme autonomy"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0173/A']
order: 30
---

## Goal

The PM and coordinators act on the programme's autonomy, with skills no longer than today: the PM reads its programme's preset to decide what it decides itself and what it brings to the user, and under `merge: all` has stories and final PRs merged into `main` after its live check and green CI (`braid accept --merge --programme`); braids keep their own preset (the brief's, else `BRAID.md`'s); `AGENTS.md` says the programme's `free` counts as the user's recorded, time-bound request to merge into `main`.

Expected size: about 150 changed lines in 5 files, no net growth of the skills.

## Start here

- `.agents/skills/braid-pm/SKILL.md`: "Taking a goal" step 5, "Running" items 3 and 4 (the `free` line and the exception line), "Answering coordinators", "Checking the result live" (Pass).
- `.agents/skills/braid/SKILL.md`: "Launched by a PM" (the limits on the PM's go for a merge into `main`).
- `.agents/skills/braid/references/autonomy.md`, `docs/autonomy.md` ("A braid a programme manager runs").
- `AGENTS.md`, "Hard limits" (who merges into `main`).
- 0173/A's report: the commands as built.

## Change

- braid-pm: the PM reads `braid programme autonomy <slug>` at each wake where it decides or merges, and on the board's `Autonomy:` message; its preset's table decides what the PM decides versus forwards to the user; under `merge: all` a passed live check plus green CI means telling the coordinator to merge with `--programme`, otherwise the handover goes to the user as today. Launches set no `--autonomy` (braids run on the project default), and the exception line shrinks to what no preset says.
- braid "Launched by a PM": the PM's go for a merge into `main` is a merge on the user's recorded request only through `braid accept … --merge --programme`, which checks it.
- `AGENTS.md`: the one-line change to the hard limit on merges into `main` (decision 3).
- `docs/autonomy.md`: the two layers.
- `.agents/skills/braid/assets/braid-md.md`: the BRAID.md template still shows `checks: []`, which since 0173/A reads as `all` and makes `braid check` warn; show the form 0173/A documents (review of #611, non-blocking).

## Already decided

- See the braid's "Already decided". These are skill and `AGENTS.md` changes the user asked for here (decision 3); the user merges the final PR.

## Out of scope

- Briefs of running braids (they keep their preset); `BRAID.md`.

## Completion

- [ ] braid-pm and braid say, in place of the `free` handling, how the programme's preset decides the PM's merges and asks; neither skill gets longer
  Proof: the diff; `wc -w` of both SKILL.md files before and after in report.md.
- [ ] `AGENTS.md` names the programme's `merge: all` as the user's time-bound request to merge into `main`, and nothing else in it changes
  Proof: the diff of `AGENTS.md`.
- [ ] The skill text and the CLI agree: every command the skills name exists with those flags
  Proof: report.md lists each command named and its `--help` line.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
