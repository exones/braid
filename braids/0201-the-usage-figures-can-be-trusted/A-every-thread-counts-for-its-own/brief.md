---
id: '0201/A'
title: "Every thread counts for its own programme"
status: Planned
labels: ["kind:story", "tier:L", "ask:data", "ask:architecture"]
dependencies: []
order: 10
---

## Goal

Every thread and event in the trace carries the programme of its own project's braid, or none, whichever project's checkout the collector runs in. What was stored wrong can be corrected safely.

Expected size: about 550 lines in 9 files, half of it tests.

## Start here

- `../brief.md`: faults 1 and 2 with their checked causes.
- `src/trace/record.ts`: `programmeMap`, `pmThreadMap`, `tieProgrammes`, `recordThread` (gives up after the 5 s wait and only counts the failure).
- `src/commands/trace.ts`: `collect` ties with the plans of its own folder. `src/trace/ticker.ts`: the board runs it every 5 minutes in one checkout.
- `src/trace/collect.ts` (`projectId`, `tieSession`, the compaction events), `src/trace/collect-t3.ts`: a thread whose title names no repository gets a hash as its project (`claude-…`, `t3-…`).
- `src/trace/events.ts`: `traceCommandEvent` writes no programme. `src/trace/threads.ts`: `upsertThread`, the tie ranks.
- `src/projects/list.ts` (`readProjects`): a project's name in the list can differ from its repository's name, which is what `threads.project` holds (`titleRepoName`).

## Change

1. **Match on project and braid.** `tieProgrammes` reads the plans of every project in braid's list (without a list: the checkout it runs in, as now) and gives a thread a programme only when project and braid both match. The rule for a PM thread by its thread id stays. The last rule, a programme's name in the title, applies only within the thread's project. No match: empty.
2. **A hash becomes a project** where it can be told: a transcript folder or T3 project that belongs to a listed project's checkout or one of its worktrees. Only the project's name is stored, never a path. What can't be told keeps its hash.
3. **Events** get their programme the same way, from project and braid, new and stored ones, compaction events included.
4. **A launch or title record that can't be written is kept** in a small file beside the database (only the columns `threads` allows) and written at the next collect, once. A record that fails for another reason than a lock is not retried for ever.
5. **`braid trace repair [--write]`**: without `--write` it changes nothing and prints, per project, the threads and their usage that would move, from which programme to which, and what stays without one. With it, it first makes a consistent backup beside the database (`VACUUM INTO`, a name with the date, never over an existing file), says where it is and how to go back, then corrects in one transaction. It corrects a tag only when it knows the thread's project and the tag belongs to another project. A tag of a programme whose plan is gone is kept. A second run finds nothing to do.
6. **`braid stats` and the Metrics page say how much usage of the range has no programme**, in units and percent, also when a programme is chosen.
7. **The collector stays light:** a project whose plan branches haven't moved, with no thread left to tie, costs one `git` process per collect.

- Shared: `programmeOf`, `recordThread`, used by `braid launch` and `braid title`; `insertEvent`, used by every command.

## Already decided

- One new command word, `repair`, under `braid trace`: an explicit step with a dry run, instead of a silent correction at the first collect. The PM's approval of the plan covers it.
- No schema change here.
- A wrong programme is worse than none.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "another project", "programme X".
- **The real trace database is read-only for you.** Any command of your build that opens it for writing migrates it, and the installed braid then refuses it as newer; almost every braid command does, because it records an event. Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.

## Out of scope

- What holds the database for 5 seconds. If you find it on the way, write it under "For later items".
- The ratio, the strands, the shares and the prices (0201/B, C, D).

## Failure modes

Each needs a test: two projects with the same braid number; the database locked during a launch, then a collect; the program killed between the backup and the correction, and in the middle of the correction; a full disk or a taken name for the backup (nothing is corrected); a listed project whose folder is missing or whose plans can't be read (the others are still tied and nothing is cleared); an unreadable file of kept records; two collects at once.

## Completion

- [ ] Two projects that share a braid number each keep their own programme, and a thread that matches no project has none
  Proof: a test with two repositories and equal numbers, run from each checkout; it fails on today's code.
- [ ] A launch during a lock ends up in the trace with its programme after the next collect, once
  Proof: a test that locks the database, launches, unlocks and collects twice.
- [ ] Threads titled before their braid stood in a plan get their programme later, also in a project other than the collector's
  Proof: a test for each.
- [ ] Events filtered by programme hold that programme's holds, asks and CI waits
  Proof: a test, and the counts before and after on the copy.
- [ ] `braid trace repair` is right on a copy of the real database
  Proof: readiness first (the copy's row counts equal the original's at the time of the copy). Then the table before and after for the study's seven days against its hand count, which the launch message names: the wrongly filed usage (332M) goes to 0, the usage with no programme (462M in the other project) falls under 5% of that project's usage, and the sum over all programmes and "none" stays the same to the unit. The threads left over are listed by kind with why. It fails if any thread loses a tag its own project's plan gives it.
- [ ] The backup opens, holds the same rows as before the correction, and the way back is tried once on the copy
  Proof: the counts and the commands in report.md.
- [ ] A collect starts no more `git` processes than point 7 allows
  Proof: the counts in a test with a stand-in for `git`, three projects, one of them with ten plans.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
