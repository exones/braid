---
id: '0097/T'
title: "The board keeps 0097/D's useful half, or none of it"
status: Planned
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0097/S']
order: 53
---

## Goal

0097's load box is decided once and for all. This strand takes out of 0097/D (The board's event loop never blocks) what most likely made the board slower, and runs 0097/S's comparison once more on a GitHub runner. If the box holds then, the rest of 0097/D stays. If it doesn't, for any reason, 0097/D goes out completely in this same strand. The PM's decision, 2026-12-24 (fuzzy-monkey-0dmz, option A).

Expected size: about 350 lines, nearly all removed, in 15 files; if 0097/D goes out completely, about 1,500 removed lines, tests included.

## Start here

- `../S-the-board-under-load-measured-on-a/report.md`: the result, where the time may come from, and "How to repeat it"; its `run/` holds every tool.
- `../D-the-board-s-event-loop-never-blocks/report.md`: what 0097/D changed and why, part by part. Its merge is 32b2a5c12 (`git diff 32b2a5c12^1 32b2a5c12`).
- `../P-braid-status-reads-github-and-t3-side-by/report.md`: it changed `src/board/github.ts` and `src/board/t3.ts` after 0097/D.

## Change

- **Out:** the worker thread that starts processes (`src/braids/offthread.ts`, `src/braids/offthread-worker.ts`, `processesOffThread` in `src/commands/board.ts`, and their users `src/board/github.ts`, `src/board/t3.ts`, `src/board/tailnet.ts`, `src/braids/gitio.ts`); `git cat-file --batch` in the shared queue of four; the asynchronous read of static files. Each goes back to what it was before 0097/D.
- **Stays:** the JSON written once per snapshot; `.braid/resumed.json` read at most twice per programme; the Metrics page without the table count, its view kept; the asynchronous last steps of a refresh, with the snooze record written in its own worker (`src/braids/snooze-worker.ts`: it is about the record's lock, not about starting processes); the log line on the loop's delay; the thread reads over the `t3` command line (12 at first, missing ones remembered) with everything that makes a Hold, pause, Go or Release safe beside them (`sureOf`, `askNext`, `knowsHeads`).
- **The compared commits.** Make the removal as one commit R whose only parent is 326a163cebe4b453ba38fd36dd80d8d92fdf2968, then merge R into this strand's branch. Side A is 8c34ba2735dc6a703bb3694afd6e5cffadc75b8b (without 0097/D, as in 0097/S), side B is R. So both sides are as in 0097/S, and 0097/P is on neither. Check with `git diff 8c34ba27 R` that only the parts under "Stays" are left, and that merging R loses nothing of 0097/P.
- **The run.** The workflow of 0097/S on a throwaway branch `tmp/0097-T-load`, with the same data, seed, delays, gates, settling and order A, B, A, B, and the known bad case first. The tools stay as they are; only `SIDE_A`, `SIDE_B` and the names change. The job `main` decides; `scan` informs.
- **The rule is 0097/S's, unchanged:** the box holds only if none of the five values is worse and at least one is better. The log line on the loop's delay must not tilt it: say in the readiness table that only B has it.
- **If the box doesn't hold,** also with nothing worse and nothing better, or "can't decide": take 0097/D out completely, with its tests and its docs, as 8c34ba27 has it, and keep 0097/P. No further run, no search for the cause. End the run with the result first; the coordinator says go.
- Docs: `docs/board.md`, `docs/decisions.md` and any other text that describes what is taken out.

## Already decided

- The PM, 2026-12-24 (fuzzy-monkey-0dmz): the strand only removes or keeps what 0097/D already has, nothing new. One run, no further round.
- The coordinator, 2026-12-24: the asynchronous read of static files goes out too, because 0097/S names it as the likely reason that `/` is slower also in the usual case.
- 0097/D's early runs on the user's computer are a hint only (one run each, on unfinished code). Report and PR say so wherever they are named.
- No load run on the user's computer (the user, 2026-12-23), and until the PM lifts tonight's limits no test there either: CI is the proof.
- A run that breaks off for a reason outside the board (the runner stops, a download fails) is named and may be started again; a finished run counts, whatever it says.

## Plan

1. R: a commit on 326a163c that restores `src/braids/gitio.ts`, `src/board/github.ts`, `src/board/tailnet.ts` and `runT3`'s runner to 8c34ba27, deletes `offthread.ts` and `offthread-worker.ts`, takes `processesOffThread` and the asynchronous static read out of `src/commands/board.ts`, changes `docs/board.md` to match, and removes the tests of what went out (the log line's test moves to `board-loop.test.ts`).
2. Merge R into this branch, keep 0097/P, draft PR into the braid branch, CI.
3. The workflow of 0097/S on `tmp/0097-T-load` with `SIDE_B` = R and new names, nothing else; then end the run and wait.
4. Result by 0097/S's rule; report.

## Out of scope

- Any new speed-up, any profile, the first minute after a start (0097/E), and `main`: nothing of 0097/D goes there with this strand.

## Completion

- [ ] R holds 0097/D without the three parts under "Out", and nothing else changed
  Proof: report.md lists each part of 0097/D as out or kept with its files; `git diff 8c34ba27 R` shows no `offthread`, no capped `cat-file` and no asynchronous static read; the tests of the kept parts pass in CI, and each test removed or changed is named with its reason.
- [ ] The comparison ran on one runner in one job, on the same made-up data as 0097/S, and the readiness tables of both sides match
  Proof: the run's link and the tables in report.md: commits, data and seed, cores and memory, gates, refreshes, delays. A side whose row differs gives no verdict. The known bad case shows in the loop's maximum and the pages' p99.
- [ ] report.md says whether 0097's load box holds, by the rule fixed in 0097/S, with both runs of each side for all five values
  Proof: `sum.mjs`'s output under `run/`; the rule's text is unchanged from 0097/S.
- [ ] The branch holds what the result asks for: 0097/D's kept parts if the box holds, nothing of 0097/D if it doesn't; 0097/P's work is whole in both cases
  Proof: `git diff` of `src`, `test`, `web` and `docs` against R merged with the braid branch, or against the braid branch with 0097/D's merge taken out; the tests of 0097/P pass in CI.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI's test counts on both systems.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
