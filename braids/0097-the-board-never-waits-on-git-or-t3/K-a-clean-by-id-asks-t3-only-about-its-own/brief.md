---
id: '0097/K'
title: "A clean by id asks T3 only about its own threads"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/B', '0097/U']
order: 56
---

## Goal

`braid clean <id>` ends in seconds also when braid has no thread list from T3, for the coordinators who run it after every merge. Today, without a list, it asks T3 about every old record of other braids, one by one: two coordinators saw 217 and 224 of them on 2026-12-23, and one run took over 7 minutes. Another `clean <id> --yes` in a large project took 786 s the same day, asked about 317 old records and had no thread list over the sign-in (the PM).

The same holds for `braid status <id>` and `braid accept <id>` when the read over the sign-in gives nothing and T3's command line can't finish its thread list: another coordinator saw `status` take over 8 minutes and `accept` fail twice on 2026-12-23, on the braid from before 0097/A.

Expected size: about 200 lines in 7 files.

## Start here

- Start only when 0088/K (braid clean never removes a folder an idle T3 thread still has) is in `main` and `main` is merged into this braid's branch.
- `src/t3/thread-folders.ts` (0088/K): one read of T3's own database gives the folder of every thread, signed in or not; what it can't tell keeps the folder.
- `src/commands/clean.ts`: `heldByThread` and `heldNow` (0088/K), `othersOf`, and the walk through old records of other braids that name no folder.
- `test/clean-item.test.ts`: the two tests about another braid's old record.

## Change

- `src/commands/clean.ts`: a clean by id asks T3 only about the item's own recorded threads and walks no other braid's records, with or without a thread list. Whether another thread has a folder comes from 0088/K's read.
- `test/clean-item.test.ts`: "asks T3 about another braid's old record only when the thread list says it works or doesn't list it" becomes "asks T3 about no other braid's records"; "keeps a checkout that a running thread of another braid's old record (no folder) works in" keeps its meaning and names the thread from the database's answer.
- `docs/cli.md`: what a clean by id asks T3, if it says otherwise.
- `src/commands/coordinate.ts` (`readAgents`, `braid status`), `src/t3/read.ts`: without a finished thread list, ask T3 by id about the item's own recorded threads. `status` shows what they say and names the list as unread, within its limit. `accept` refuses at once when one of them runs, naming it.

## Already decided

- The PM, 2026-12-23: a clean by id never walks other braids' records, with or without the sign-in.
- The coordinator, 2026-12-23: it left 0097/B's third round, because without 0088/K a signed-out clean by id would keep nearly every folder, or go on walking.
- 0088/K's rule decides what may go; this strand doesn't loosen it. Where its read can't tell, the folder stays, with the reason.
- Reading the running threads of the project's own list stays (0097/J).
- The PM, 2026-12-23: `accept` isn't loosened. It refuses whenever a running worker can't be ruled out, so the item's own idle threads alone are not enough without the list: a thread nobody recorded may work in the item's checkout. If 0088/K's read of T3's database could rule that out, propose it in the plan and wait for the answer; don't build it unasked.
- Signed in, `status` and `accept` already read T3 without the command line (0097/A, 0097/J); that path stays as it is.

## Out of scope

- The whole-project clean's own reads.
- A stuck `t3` or git step: 0097/G (braid clean says what it is doing and stops a stuck step).

## Plan

Boxes against the code at fdbe5011, read before writing (nothing ran):

- "No record of another braid": does not hold. `readItem` still takes other braids' records that name no folder or a worktree of this braid (`others`), one `thread show` each without a list.
- "Another braid's thread keeps its folder, the line names it": holds for the folder rule: `heldByThread` judges every removal by 0088/K's database read and names the thread, or says why the database can't be read (`src/t3/thread-folders.ts`, `folderHeld`; `test/clean-stored.test.ts`). The tests the box asks for, about another braid's recorded thread on a clean by id, are missing.
- "Own folders still go": holds by `folderHeld`'s own-children exception; no test with other braids' old records and no list.
- "`status` and `accept` without a finished list": does not hold. `accept` refuses as unread without naming a running thread, `status` shows `?` everywhere.

0097/P's limit, 0097/O's lists and 0097/G's partial read and total limit stay as they are.

Steps:

1. `readItem` asks about the braid's own records only; the other records, `braidTrees`, `fallbackReviews` and clean's use of the second thread list go.
2. `src/t3/read.ts` says when the command line is about to list. `accept` and `status` then, only while that list is still pending after a short grace (5 s, or a tenth of the limit), ask `thread show` for their own recorded threads and keep the answers; a thread asked once is not asked again by the same read.
3. `accept` refuses as soon as one of them runs, naming it; `status` shows what they say and that the list is unread.
4. Tests, docs (`docs/cli.md`), decisions.

## Completion

- [x] A clean by id, dry run and `--yes`, asks T3 about no record of another braid, with a thread list and without one
  Proof: a test with many old records of other braids counts the T3 calls in both cases; it fails on the code before this strand.
- [x] A folder that a thread of another braid has, running or idle, stays and the line names the thread; with the database unreadable it stays and says why
  Proof: tests for each, with T3's command line answering and down; they fail when the database check is taken out.
- [x] The finished item's own folders still go when only its own stopped threads have them, also without a thread list
  Proof: a test with old records of other braids that name no folder present.
- [x] With no sign-in and a thread list that never finishes, `status <id>` still shows the item's own recorded threads and says the list is unread; `accept <id>` refuses, at once when a recorded thread runs, and otherwise because a running worker can't be ruled out
  Proof: tests with a fake `t3` whose list hangs and whose `thread show` answers, for a running and for an idle recorded thread; they fail on the code before this strand.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
