---
id: '0204/A'
title: "Clicks are saved first: the outgoing list behind answers and snoozes"
status: Planned
labels: ["kind:story", "tier:L", "ask:data", "ask:quality"]
dependencies: []
order: 10
---

## Goal

An answer, acknowledgement, dismissal, changed answer, snooze or bring-back is saved on this computer in milliseconds, and the board gets it onto the record, pushed and told, through crashes, restarts, updates and network faults.

Expected size: about 800 lines in 12 files, half of them tests.

## Start here

- The braid's [brief](../brief.md): "How it works" and "What it is built from".
- `src/commands/board.ts`: `answerAction`, `refuseKnownClosed`, `postAction`, how the board starts and stops; `src/commands/snooze.ts`: `snoozeAction`.
- `src/commands/requests.ts`: `boardAnswer`. `src/braids/snoozes.ts`: `writeSnooze` and its thread.
- `src/braids/gitbranch.ts`: `writeBranchG` (the push, `unsure`, the commit that stays local) and `ownMessage` (`Braid-Write:`).
- `src/board/wake.ts`: `startPageWake`, `tellOwed`, the marks. `src/board/snoozetell.ts`.
- `src/braids/state.ts`: `ensureStateDir`, `locked`, `renameRetry`.
- `web/src/waits.ts` and `src/board/tap.ts` (0208): the phone's 5 seconds before a click is sent, and `closing`, the send of a page being hidden.
- `src/commands/board.ts` `/api/all` and `src/board/combined.ts`: what the page reads.

## Change

- **The list** (`src/board/outgoing.ts`, new): `.braid/outgoing/<time>-<id>.json` in the main checkout, one file per click:

  ```json
  { "version": 1, "id": "c-4f19a2c07be1", "at": "2026-12-26T14:02:11.120Z", "action": "answer",
    "body": { "handle": "yellow-bear-7f3k", "text": "A" }, "label": "Answer to 0412: A, keep both",
    "tries": 0, "lastTry": null, "error": null, "state": "waiting" }
  ```

  Written to a temporary file, flushed to disk and renamed before the reply. `state` is `waiting`, `refused` (came back; it waits for the user) or `failing`. Progress isn't stored.
- **The runner:** one per project, in click order. An entry that fails for a while lets entries of other items pass, never a later one of the same request or programme. The waits between tries are 5 s, 15 s, 1 min, then 5 min. A lock per list, so two boards never work the same one.
- **Done once:** the record commit of a click carries a line `Braid-Click: <id>` beside `Braid-Write:`. Before a second try the runner looks for that line on the local branch and on `origin`. The event keeps the time of the click.
- **The push:** a function that pushes what the local `braid-records` has and `origin` lacks, with the rules of `writeBranchG` (never forced; the other side's commits merged in). The runner uses it until the entry's commit is on `origin`.
- **The actions:** `answer` (with `close` and `change`) and `snooze` check, save and reply `{ ok, saved: <id> }`. The page sends the id with the click, so the same click sent twice is saved once. `facts` stays as it is, and so does the `tap` line in the board's log. A send with `closing` carries the id too; nobody may see its reply. New actions: `outgoing-retry { id }`, `outgoing-take-back { id }` (refused once the record write has begun) and `outgoing-close { id }` (a refused one).
- **The log:** the board's log gets one line when a click is out and one when it fails or is refused: the action, the request's name and the time since the click, never the text.
- **What the page reads:** `/api/all` carries the list with each entry's steps. A saved answer also stands under Decided, so a tap still waiting on another page stops with the right reason (`useSettleWaits`) instead of "it was withdrawn". The questions, counts, snoozes and pushes to the phone take a saved click as done, on every open page; a refused or unwritten one (after a minute) counts as open again. One function does it, over the last snapshot.
- **Until 0204/B:** the page of today shows a saved answer as recorded and a saved snooze as made, and a refusal that comes later as a plain line at the bottom of the window.
- **An update:** the new version takes the files up as they are. A file it can't read (damaged, or a newer `version`) is kept, shown as failing with its name, and never deleted or guessed at. `braid board service` start and stop, and `scripts/Install-Skills.ps1` through them, wait for the running step at most 10 s.
- Shared: `writeBranch*` in `src/braids/gitbranch.ts` (every record, inbox and plan write); `answer` and `snooze` in `/api/action/*` (the page); `/api/all`.

## Already decided

- The user, 2026-12-26 (orange-rocket-gt6v): "A. Yes, deleted once it is out". So: one file per click in `.braid/outgoing/`, deleted once the click is recorded, pushed and told; no history of sent clicks; an update takes the files up and never deletes one it can't read; the `Braid-Click:` line in the record's commits. Another stored field or form is asked first.
- The text is checked for private details before it is saved, as today before it is recorded. The file stays in `.braid/`, which git ignores.
- On the phone the click starts when 0208's wait ends. The wait itself isn't saved and doesn't change.
- **Isolation:** a test board or a demo runs with a home of its own (`~/.braid` is never used) and a `trace.json` of its own that names a copy of the database. A copied `trace.json` still names the real one. No `braid board service ...`, no real Scheduled Task, no clipboard.
- The guard of the actions (the token, the Tailscale owner and header) doesn't change, and the new actions sit behind it.

## Failure modes

Each has a regression test:

- The board is killed: after the save, during the write, after the local commit, during the push, after the push, after the send and before its mark.
- The reply gets lost and the page sends the click again.
- Offline for an hour with five clicks, then online: five events in order, pushed once each.
- A push cut off so that it may have arrived.
- Somebody answers on `origin` first; and the same while this computer is offline.
- The page is hidden during the phone's wait: the click is saved once, also when the page then sends it again.
- Answer, then a changed answer of the same request, both still outgoing.
- Two boards on one project.
- A damaged file, a file of a newer version, a folder that can't be written (then the click is refused at once, in words, and the page keeps the text).
- The lock of the record held for longer than a minute.

## Out of scope

- The new page parts (0204/B). Moves, Hold and Release (0204/C). Merge and Start (0204/D).

## Completion

- [x] `answer` and `snooze` reply once the click is on disk, without `git`, `gh` or `t3`; one exception (the user, 2026-12-27, soft-bridge-cell): a second answer to a question whose first answer already failed a try may wait up to 10 s for `git`, and is refused in words when `git` doesn't reply
  Proof: a test with runners that never answer gets the reply within 1 s and finds the file; it fails on `main`. A test that makes the save fail gets a refusal, never "saved".
- [x] Every case under Failure modes ends with the click once on the record, or back with its reason
  Proof: one test per case against a real local git repository with a second clone as the other computer. The kill tests stop a real board process, not a mock. Known bad case: with the `Braid-Click:` lookup switched off, the test of a kill after the local commit must fail.
- [x] A failed push is tried again without anybody writing
  Proof: a test with an `origin` that refuses, then accepts: the commit arrives with no further write; on `main` it stays local.
- [x] A saved click counts everywhere as done, on every open page, and its question isn't pushed to the phone
  Proof: tests of `/api/all`, the counts and the notifier with an entry on the list, and with one that came back.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `gitbranch.ts`: the `Braid-Click:` line, `clickOn` (where a click's commit is) and a write with no change that only pushes. `requests.ts`, `snoozes.ts`: pass the click's id and time through.
2. `src/board/outgoing.ts`: the files, the runner, the overlay (`over`) and the page's rows. `src/commands/clicks.ts`: what an answer and a snooze check, write, tell and show.
3. `board.ts`: `answer` and `snooze` save and reply; the three `outgoing-*` actions; `/api/all`; stop waits for the running step.
4. The page: an id per press, reused when its reply was lost; the reply read as recorded; a line for what came back.
5. Tests: `board-outgoing.test.ts` (network, second computer, second board, files, counts and pushes) and `board-outgoing-kill.test.ts` (a real board process killed at seven points).
6. Docs: `board.md`, `decisions.md`, `braids-format.md`, and the other files of `docs` checked.
