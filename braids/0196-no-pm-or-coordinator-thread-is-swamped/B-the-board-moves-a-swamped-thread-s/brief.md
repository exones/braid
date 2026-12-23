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

**Settled before the start (the braid's log, 2026-12-23): the board's T3 sign-in may cancel, edit and reorder in another thread.** Tried on a scratch thread with made-up messages: the sent message lands last in the lane and is in the database at once, with its run id from the send; a cancel took 35 to 56 ms and the text stayed; a cancel of a message already cancelled or running is refused with code `orchestration_error` and "… is not queued". The same code can mean other failures, so what happened is read from the database, not from the error.

1. **The file:** `~/.braid/worklists/<thread>.jsonl`, one per thread, lines only added: an entry (run id, sender thread, braid, exact time sent, time taken, full text) or a change of state (`taking`, `open`, `delivered`, `withdrawn`, `done`). Every write under the file's lock and flushed to disk. Local and never committed: it holds private text.
2. **The sweep** (`src/board/sweep-queue.ts`, a step in the `wake` list of the acting board), when more agents' messages wait than the threshold, in the user's order:
   1. **Mark the boundary.** Queue the worklist message below (`t3_thread_send`, mode `queue`, which gives its run id) and read the queue back to see where it landed. Not found there: sweep nothing.
   2. **Save.** Every message before it that may be swept goes to the file as `taking`, flushed. "Before" is a lower `queuePosition` in T3's lane of messages, never the time and never the order across the three lanes. Nothing behind it is touched.
   3. **Remove.** Cancel those, at most 4 at once and 25 per refresh; the rest at the next refresh, with the same boundary. After each cancel the database says what happened: cancelled, so `open`, with the text read once more; started, so `delivered`; still queued, so again next time.
   - So the message ends up at the front by itself, behind only the user's and other messages that are never swept. No reorder.
   - **May be swept:** only a message with a `senderThreadId`, plain text and no attachment, helper's report, notification, schedule or wanted output. Everything else stays: the user's, the board's notices, and anything unclear. Without the database: nothing.
   - **A later sweep while a worklist message is still unread:** the same three steps with a new one as the boundary. Then, if the older one still waits, the new one is cancelled, else it stays. One remains. The older one is the one to keep: T3 lets every helper's report older than the message in front go first, so a message replaced by a younger one at each sweep could be pushed back again and again.
3. **The worklist message.** It is true at any moment, also in the middle of a sweep: it names the command, no number and no time.

   ```text
   From the board: too many messages waited in your queue, so the board moves agents' messages to your worklist. Run: braid worklist
   Handle what it lists now, newest state per braid first, then end your turn; what comes later is for your next turn. An older message never overrules a newer one: before a merge or an answer, check the PR's head or the request as it is now. Mark what you dealt with: braid worklist done <ids>
   ```

   Entries that became open after the agent last ran `braid worklist`, with no worklist message waiting: one is queued when the sweep has ended. So a restart, a failed provider or a fresh context also finds them. Open entries the agent has seen and left: one message more after an hour with the thread idle, then none, so nothing nags in a loop.
4. **`braid worklist`** (new command; `--thread`, else the host's): the open entries by braid, the newest first, older ones of the same braid marked "older"; an entry not yet cancelled isn't shown. It opens with the time to the second, what was taken when, whether the thread is held ("read and note, act on nothing until Go"), and, during a sweep, "12 more are on their way: run it again before you end". `done <ids>`, `--all` (done ones too), `threshold [<n>|off]`.
5. **The threshold**, for the whole machine: `~/.braid/worklist.json`, 10 when absent; "short again" is a third of it, rounded down (3). `off` stops the sweep.
6. **The alarm.** Open work is what waits in the queue plus what is open in the file. Above the threshold for 60 minutes and not lower than at their start: one push, and a mark where the "Long thread" mark is: "Too much for one thread: 34 open, 21 new and 12 done in the last hour, the oldest since 09:12". Again only after open work was short. While it is on, the board's reminders to that thread wait.
7. **Old entries:** the acting board removes entries done, delivered or withdrawn over 7 days ago, once a day. An open one is never removed.

- Shared: the `wake` list in `src/commands/board.ts`; `noticeGate` (0196/A), used by every notice.

## Plan

1. `src/usage/t3queue.ts`: each waiting message's sender, place in the lane and first field beyond plain text; `readT3Runs` for what became of single messages.
2. `src/board/worklist.ts`: the two files (append under the lock, flushed; torn lines; clean after 7 days), the threshold, the worklist message, the open work and its mark.
3. `src/board/sweep-queue.ts`: the step after `userFirst`: restore, boundary, save, remove, one message stays, follow-up messages, alarm.
4. `src/commands/worklist.ts` and `src/cli.ts`: the command and its help; `src/commands/board.ts`, `feed.ts`, `remind.ts`, `web/src/App.tsx`: the step, the mark, reminders that wait.
5. `test/worklist.test.ts`: a made-up T3 with a real SQLite file; one test per failure mode of the brief.
6. Docs: board.md, cli.md, braids-format.md, decisions.md.

## Already decided

The cases and their outcome:

| Case | Outcome |
| --- | --- |
| A burst during the sweep | Behind the boundary, so not touched. Above the threshold again: a later sweep, the same file, and still one worklist message. No extra turn. |
| Steady inflow, faster than the agent works | The queue stays short and the file grows. The alarm counts both, so it goes off after an hour. The senders are slowed only softly: reminders wait, news wakes nobody (0196/C), and the PM gives no new Go while it is behind. What really helps is the user's: fewer slots or a second PM. |
| Two sweeps or two boards at once | One acting board per repository, and the file's lock. An id already in the file isn't written again. |
| The board stops after the message, before saving | The message is there and the file has nothing new: the agent runs the command and sees that. Harmless. The next refresh sweeps with a new boundary. |
| The message can't be found after sending, or it started at once | Nothing is swept. The next refresh looks for the same message first and sends another only when that one has started; after three times it is named in the log. A worklist message is known by its run id in the worklist file, else by its first line, so a restart never leaves two. |
| The agent reaches the message in the middle of a sweep | The command shows what is open and says more is coming; what opens after that gets a message of its own. |
| The queue isn't in time order: T3's three lanes, or the user reordered it | Only the position in the lane of messages counts, and all that may be swept is in that lane. Helpers' reports and notifications stay, and older ones still go first. |
| The board stops halfway through saving or removing | `taking` entries are settled by the database at the next start: a message is then in the queue or in the file, for a moment in both, never in neither. |
| T3 stops or the sign-in ends | Nothing new is taken. Entries stay `taking` until T3 answers; open ones can be read without T3. |
| Its sender edits or cancels it meanwhile | Edited: the text is read again after the cancel. Cancelled by the sender: `withdrawn`, not shown. When it can't be told who cancelled: `open`, since twice is better than lost. |
| The agent's provider is paused on a limit | The sweep goes on, it needs no agent. The worklist message waits until the resume. |
| A held programme or braid | The sweep goes on. Hold and Go are the board's messages and are never swept. `braid worklist` says that the thread is held. |
| A "merge" or an answer older than a newer message of the braid | Listed under the newer one, marked "older". The agent checks the head or the request first; `braid accept` refuses a moved head anyway. |
| The file lost or damaged | A broken line is skipped and named, the rest is read. The board keeps the run ids it cancelled in a second small file that only the sweep writes (never `broke.json`: `Signals.commit` rewrites all of it from an older read, found in the review of PR #741), and writes missing ones again from T3's database, as "restored, may be done". Is the text gone there too: the user is told how many. |

- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

Failure modes with a required regression test: stop after the message and before saving; the message not found; the agent starts it in the middle of a sweep; lanes out of time order; stop after writing and before the cancel; stop after the cancel and before `open`; the cancel's answer lost; the message started between snapshot and cancel; edited in between; a torn last line; the file gone; the disk full (nothing is cancelled); the lock held by another process; the database locked or changed.

## Out of scope

- A new look for the card (0196/D), `braid news` (0196/C), skill text (0195).

## Completion

- [x] Above the threshold every message the rule takes is in the file and gone from the queue; the user's, the board's, helpers' reports, scheduled ones and those with an attachment are untouched
  Proof: a test with one of each kind and 12 agents' messages against a mocked T3 and a made-up database; at 10 nothing happens.
- [x] No message is lost or listed twice in any failure mode above
  Proof: one test per failure mode, each checking that every id is in the queue, delivered, or in the file.
- [x] A sweep touches nothing behind its boundary, always ends, and leaves one worklist message, in front of every agent's message
  Proof: a test that adds 5 messages per refresh for 20 refreshes, some between the boundary and the cancels: one worklist message after each sweep, the oldest unread one, and none of the later messages in that sweep.
- [x] `braid worklist` lists open entries as described and marks them done, also while the board writes
  Proof: command tests, one with the board's writer and `done` at the same time.
- [x] The threshold holds for every project on the machine; absent is 10, `off` sweeps nothing, a damaged setting is named and read as `off`
  Proof: tests of each.
- [x] Open work that stays high for an hour is told to the user once
  Proof: a clock test: one push and the mark; none while it falls; none again before it was short.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/board.md, docs/cli.md, docs/braids-format.md for the two files, the help text).
- [x] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
