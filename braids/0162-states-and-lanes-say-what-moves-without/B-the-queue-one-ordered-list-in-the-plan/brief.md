---
id: '0162/B'
title: "The queue: one ordered list in the plan file"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: ['0162/A']
order: 20
---

## Goal

The queue is one ordered list in the programme's plan file (braid 0162, "Already decided" 7, 9, 11, 16, 17): `braid queue <n> [--at k]`, `braid unqueue <n>`, `braid queue` (the line), `braid queue --order a,b,c` and the runner's `braid queue --take` all edit the plan file's `queue:` list on `pm/<slug>`, each as one commit; a start removes the braid from the list. The mid-way wait gets one verb, `braid wait <n> --for pm | --for <braid> | --until <time>`, replacing `braid queue <n> "<what>" --for pm` and covering, for this purpose, `braid ask --to <braid>` and the timed self-wait; today's braid-branch CI wait becomes `braid ci <n>`. Every old form keeps working and names the new one.

Expected size: about 800 lines in 12 files.

## Start here

- `braids/0162-…/brief.md`.
- `src/braids/plan.ts` and `.agents/skills/braid-pm/references/plan-format.md`: the plan file and its YAML subset.
- `src/commands/queue.ts`, `isQueued` / `liftQueue` in `src/braids/requests.ts`: today's `braid queue` (0145).
- `src/braids/gitbranch.ts`: how the record branch is written (lock, fetch, one commit, push); the plan branch needs the same care.
- `src/commands/wait.ts` (or where `braid wait` lives): the braid-branch CI wait, which becomes `braid ci`.
- `src/commands/requests.ts` (`braid ask --to <braid>`, `--to self --done-when time:`): the waits `braid wait` takes over.

## Change

- `src/braids/plan.ts`: a `queue:` list of braid numbers; `braid check --plan` refuses a number not in the rows, one twice, or one not Planned.
- A writer for `pm/<slug>` that edits only the front matter's `queue:` and commits and pushes it at once, retrying on a moved tip, never touching the PM's other lines. It goes through `writeBranch` in `src/braids/gitbranch.ts`, so it gets 0164's push flag (`-c lfs.locksverify=false`) and its warning when a push stays local; 0164 (PR #574) merges into `main` before this strand starts, and the braid branch takes `main` first. Shared: the board's drag and drop (0162/E) calls it.
- Leftover 2026-12-14-qbnw (taken into 0162/B by the PM's decision): braid tables (`braid queue`'s Thread column, the hold and pause output) show the first 8 characters of a T3 thread id, which an agent can't use to reach the thread. Print full thread ids wherever an agent may copy one, or have `--thread` expand an unambiguous short id and say in the table header that the column is shortened.
- Commands: `braid queue <n> [--at k]` (a Planned braid of a programme; outside any programme it refuses: "no programme runs <n>: start it with braid launch or the board's Start"), `braid unqueue <n>`, `braid queue` (the line, per programme: place, braid, title, since), `braid queue --order`, `braid queue --take [--programme <slug>]` (prints the first and removes it). `braid launch` of a braid still in the line removes it.
- `braid wait <n> ["<what>"] --for pm | --for <braid> | --until <time> --thread <id>` and `braid wait <n> --lift [--by pm|coordinator]`: one record per wait, read by the board as the Working card's "waits on the PM / 0162 / until 14:00". `--for pm` writes what today's `braid queue <n> … --for pm` writes; `--for <braid>` and `--until` write what `braid ask --to <braid> --done-when braid:<n>` and `braid ask --to self --done-when time:<iso>` write today, so the board's wakes and reminders keep working. The old forms still work and print one line naming `braid wait`.
- `braid ci <n> [--timeout <minutes>]`: today's braid-branch CI wait, same exits. `braid wait <n>` without `--for`/`--until`/`--lift` still runs it and prints one line naming `braid ci`.

## Already decided

- One list in the plan file, edited by command or drag and drop, one commit each (answer fancy-otter-4xu5, 3). A braid outside a programme has no queue. A queue on a programme's item with a free slot starts at once: that is the runner's (the PM's) part, 0162/F.

## Out of scope

- The board's lanes (0162/D) and the drag and drop itself (0162/E).

## Completion

- [ ] `queue`, `unqueue`, `--order`, `--take` and a start each leave the plan file's `queue:` as expected, as one pushed commit to `pm/<slug>` that changes no other line
  Proof: tests on a temporary repository with a `pm/<slug>` branch and a remote: the file and `git log -1 --stat` after each; a concurrent push in between is retried, not lost.
- [ ] Refusals: a braid outside any programme, not Planned, already in the line, or a strand id
  Proof: one test per refusal with its text.
- [ ] `braid wait --for pm`, `--for <braid>` and `--until` write the records today's queue, braid wait and timed wait write, and the board's wake and reminders still fire on them; `braid ci` is today's CI wait; every old form still works and names the new one
  Proof: today's queue, wait and CI-wait tests run against the new verbs; one test per old form; a wake test on a `--for <braid>` wait.
- [ ] Thread ids an agent may copy from braid tables (queue, wait, hold and pause output) reach the thread: full ids, or a short id that `--thread` expands, the header saying it is shortened
  Proof: a test per table; one copying a printed id into `--thread`.
- [ ] A plan file without `queue:` still reads
  Proof: today's plan fixtures pass.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
