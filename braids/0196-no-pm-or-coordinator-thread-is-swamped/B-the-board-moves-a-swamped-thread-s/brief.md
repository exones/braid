---
id: '0196/B'
title: "The board moves a swamped thread's messages to a worklist file"
status: Planned
labels: ["kind:story", "tier:L", "ask:architecture", "ask:data"]
dependencies: ['0196/A']
order: 20
---

## Goal

When too many messages wait in a PM's or coordinator's thread, the board moves the agents' messages to a worklist file by code, without losing or doubling one, and the thread gets one message that says so. When the open work keeps piling up, the user is told once.

Expected size: about 650 lines in 11 files, more than half of them tests.

## Start here

- `../brief.md`, "Already decided": T3's rules for order and cancel, and who wrote a message. 0196/A's report.
- `src/board/acting.ts` and `src/braids/state.ts` (`locked`, `renameRetry`): one acting board, files under `~/.braid` changed under a lock. `src/board/valve.ts`: a step per watched thread. `src/notify/notifier.ts`: a push that goes once.

## Change

**First, on a scratch T3 thread with made-up messages: may the board's sign-in cancel, edit and reorder there?** The PM's live checker does this if the worker may not use the sign-in. If T3 refuses: stop and tell the coordinator. The fallback is then: the board sweeps nothing, 0195's rule stays as it is for PMs, and the board only shows the numbers and tells the user.

1. **The file:** `~/.braid/worklists/<thread>.jsonl`, one per thread, lines only added: an entry (run id, sender thread, braid, exact time sent, time taken, full text) or a change of state (`taking`, `open`, `delivered`, `withdrawn`, `done`). Every write under the file's lock and flushed to disk. Local and never committed: it holds private text.
2. **The sweep** (`src/board/sweep-queue.ts`, a step in the `wake` list of the acting board), when more agents' messages wait than the threshold:
   - Snapshot: the messages waiting now, by run id. What comes later belongs to a later sweep.
   - Taken: only a message with a `senderThreadId`, plain text and no attachment, helper's report, notification, schedule or wanted output. Everything else stays: the user's, the board's own, and anything unclear. Without the database: nothing.
   - All of the snapshot goes to the file as `taking` and is flushed. Then cancel, at most 4 at once and 25 per refresh; the rest at the next refresh.
   - After each cancel the database says what happened: cancelled, so `open`, with the text read once more; started, so `delivered`; still queued, so again next time.
3. **The one message**, by 0196/A's rule edited while it is unread, behind the user's messages and before any agent's:

   ```text
   From the board: <n> messages for you are in your worklist, taken from your queue at <2026-12-23 21:19:07Z>. Run: braid worklist
   Handle what it lists now, newest state per braid first, then end your turn; what comes later is for your next turn. An older message never overrules a newer one: before a merge or an answer, check the PR's head or the request as it is now. Mark what you dealt with: braid worklist done <ids>
   ```

   It also names entries still open from before, so a restart, a failed provider or a fresh context finds them. With open entries and an idle thread it goes once more after an hour; after that they are only named in its next message, so nothing nags in a loop.
4. **`braid worklist`** (new command; `--thread`, else the host's): the open entries by braid, the newest first, older ones of the same braid marked "older"; an entry not yet cancelled isn't shown. `done <ids>`, `--all` (done ones too), `threshold [<n>|off]`.
5. **The threshold**, for the whole machine: `~/.braid/worklist.json`, 10 when absent; "short again" is a third of it, rounded down (3). `off` stops the sweep.
6. **The alarm.** Open work is what waits in the queue plus what is open in the file. Above the threshold for 60 minutes and not lower than at their start: one push, and a mark where the "Long thread" mark is: "Too much for one thread: 34 open, 21 new and 12 done in the last hour, the oldest since 09:12". Again only after open work was short. While it is on, the board's reminders to that thread wait.
7. **Old entries:** the acting board removes entries done, delivered or withdrawn over 7 days ago, once a day. An open one is never removed.

- Shared: the `wake` list in `src/commands/board.ts`; `noticeGate` (0196/A), used by every notice.

## Already decided

The cases and their outcome:

| Case | Outcome |
| --- | --- |
| A burst during the sweep | Not in the snapshot. Above the threshold again: the next refresh sweeps it into the same file and edits the same message. No extra turn. |
| Steady inflow, faster than the agent works | The queue stays short and the file grows. The alarm counts both, so it goes off after an hour. The senders are slowed only softly: reminders wait, news wakes nobody (0196/C), and the PM gives no new Go while it is behind. What really helps is the user's: fewer slots or a second PM. |
| Two sweeps or two boards at once | One acting board per repository, and the file's lock. An id already in the file isn't written again. |
| The board stops halfway | `taking` entries are settled by the database at the next start: a message is then in the queue or in the file, for a moment in both, never in neither. |
| T3 stops or the sign-in ends | Nothing new is taken. Entries stay `taking` until T3 answers; open ones can be read without T3. |
| Its sender edits or cancels it meanwhile | Edited: the text is read again after the cancel. Cancelled by the sender: `withdrawn`, not shown. When it can't be told who cancelled: `open`, since twice is better than lost. |
| The agent's provider is paused on a limit | The sweep goes on, it needs no agent. The one message waits until the resume. |
| A held programme or braid | The sweep goes on. Hold and Go are the board's messages and are never swept. The one message adds: "You are held: read and note, act on nothing until Go." |
| A "merge" or an answer older than a newer message of the braid | Listed under the newer one, marked "older". The agent checks the head or the request first; `braid accept` refuses a moved head anyway. |
| The file lost or damaged | A broken line is skipped and named, the rest is read. The board keeps the run ids it cancelled in `broke.json` too, and writes missing ones again from T3's database, as "restored, may be done". Is the text gone there too: the user is told how many. |

- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

Failure modes with a required regression test: stop after writing and before the cancel; stop after the cancel and before `open`; the cancel's answer lost; the message started between snapshot and cancel; edited in between; a torn last line; the file gone; the disk full (nothing is cancelled); the lock held by another process; the database locked or changed.

## Out of scope

- A new look for the card (0196/D), `braid news` (0196/C), skill text (0195).

## Completion

- [ ] The board's sign-in may cancel, edit and reorder in another thread, or the fallback is agreed
  Proof: T3's answers on a scratch thread, in the log, before the rest is built.
- [ ] Above the threshold every message the rule takes is in the file and gone from the queue; the user's, the board's, helpers' reports, scheduled ones and those with an attachment are untouched
  Proof: a test with one of each kind and 12 agents' messages against a mocked T3 and a made-up database; at 10 nothing happens.
- [ ] No message is lost or listed twice in any failure mode above
  Proof: one test per failure mode, each checking that every id is in the queue, delivered, or in the file.
- [ ] A sweep never waits on its own result: new arrivals during a sweep lead to at most one waiting message of the board and no message to an agent whose one message is unread
  Proof: a test that adds 5 messages per refresh for 20 refreshes: one message, edited; every sweep ends.
- [ ] `braid worklist` lists open entries as described and marks them done, also while the board writes
  Proof: command tests, one with the board's writer and `done` at the same time.
- [ ] The threshold holds for every project on the machine; absent is 10, `off` sweeps nothing, a damaged setting is named and read as `off`
  Proof: tests of each.
- [ ] Open work that stays high for an hour is told to the user once
  Proof: a clock test: one push and the mark; none while it falls; none again before it was short.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/board.md, docs/cli.md, docs/braids-format.md for the two files, the help text).
- [ ] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
