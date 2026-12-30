# 0204/A: Clicks are saved first: the outgoing list behind answers and snoozes

## What changed

- **Saved first.** `answer` (with `close` and `change`) and `snooze` are checked against what the board already knows, written to `.braid/outgoing/`, and answered with `{ ok, saved: <id> }`. No `git`, `gh` or `t3` runs before the reply, with one exception: a second answer after failed tries of the first asks `git` for at most 10 s whether the first is recorded. A click that can't be saved is refused in words.
- **The runner** (`src/board/outgoing.ts`) takes each click through record, push and telling the agents, with waits of 5 s, 15 s, 1 min and 5 min after a failure. The file is deleted once all three are done.
- **Once.** The record's commit carries `Braid-Click: <id>`. The runner looks for that line before each write, from the second try also on a fresh copy of `origin`, and again after a write that failed.
- **A failed push** is tried again without another write (`pushBranchUnlockedAsync`).
- **One overlay** (`Outgoing.over`) gives the pages, the counts and the notifier the read with the saved clicks done. The board's own acts (wakes, reminders, the valve, pauses) get the plain read. A refused click, or one not recorded after a minute, counts as open again.
- **The page** makes the click's id and sends the same one again when no reply came. It shows a saved click as recorded and no longer waits for a whole read. What comes back is a red line at the bottom of the window, with ✕ for a refused one.
- **New actions** `outgoing-retry`, `outgoing-take-back`, `outgoing-close`, behind the same guard as the others. The page uses only the last one until 0204/B.
- **Changing** an answer works while it is outgoing: the facts and the save check both see the saved answers.
- **The log** never has an answer's text, also not in a refusal that quotes it on the page.
- **A folder that is no repository** keeps the board up; its clicks are refused in words.
- **Stopping** a board waits for the running step, at most 10 s.

## Why

Clicks took seconds, because the record was written before the reply, and one could get lost with a killed board or a lost network. A commit whose push failed stayed on this computer until somebody's next write.

## Choices the brief left open

- A later click of the same request waits until the earlier one is recorded, not until it is pushed and told. Offline, a bring-back would otherwise wait behind its own snooze and come back after a minute.
- An agent is told a second time when the board was killed after T3 took the message and before the mark was written.
- A second plain answer to a request replaces the first while nothing of the first can be on the record. From the start of its write until it is out, the second is refused ("still going out; change that one"); after that it is "already answered".
- Whether a click may be replaced or taken back is read from its file and the record, never from what this board saw: another board may have recorded it since. If `origin` can't be asked, it is neither.
- A replacement is one rename over the first one's file, so exactly one of the two answers goes out, also when a file can't be removed.
- An offline answer comes back only when somebody's later answer was on `origin` before it got there. The commit of the click says so, so it also holds after a restart, and an answer changed later on purpose isn't reported as superseded.
- Somebody's earlier answer and ours given offline are both kept and the newest counts, as the record merges today.
- "No such request" while offline is a failure that is tried again, not a refusal.
- With no `origin`, the push counts as done.

## Validation

CI runs the suites on the PR. The first run (1d1282a5) failed 8 tests: seven because a folder without Git kept the board from starting, one because it compares the whole `/api/all`. Both are fixed. While writing, the test files this change adds or edits ran here one at a time (Verified).

Size: about 1329 lines of code and 1265 of tests, against the 800 in all that the brief expected. Most of it is the runner with its overlay (about 715 lines) and the tests of the failure modes. The scope didn't grow.

## Docs

- Updated: `docs/board.md` (new section "Outgoing clicks"; Answer, While it sends, Snooze, the list of actions, stopping the service), `docs/braids-format.md` (the file's format, `Braid-Click:`), `docs/decisions.md` and `docs/decisions-history.md` (D0204.1).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text. No command changed.

## Open

For later items:
- 0204/B: buttons for `outgoing-retry` and `outgoing-take-back`, and a place for a click that is recorded but not yet pushed or told; today only `/api/all` says so.

Needs the user: none

## Impact

- components: the board's server and page. `answer` and `snooze` of `/api/action/*` reply `{ ok, saved }` instead of the recorded answer. Searched `src`, `web/src` and `test` for `"answer"`, `"snooze"`, `answerRequest`, `closeRequest`, `snoozeAction`, `answerAction` and `/api/all`: the page's `sends.ts` and `Snooze.tsx` are the only callers and are changed; `retry` keeps its reply. `writeBranch*` (hand-offs, lifecycle, pauses, plan queue, inbox, requests, snoozes) behave as before: the click's id is an optional field, and a write without a change is only made by the new push function.
- data: new files in `.braid/outgoing/` of the main checkout, and a `Braid-Click:` line in the commits of `braid-records` that record a click. The files on the record branch keep their format.
- upgrade: nothing to convert. Files of the list written by this version are taken up as they are; one of a newer version is kept and shown.
- docs: "Outgoing clicks" in `docs/board.md` and `docs/braids-format.md`, D0204.1.
- client communication: an answer on the board now shows as recorded at once, and may come back later with a red line.

## Verified

- The worker gate passes: `braid gate` (the type check, no tests), exit 0:
  ```
  > tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit
  ```
- The reply comes within 1 s while `git`, `gh` and `t3` never answer, and a save that fails is refused: the first two tests of `test/board-outgoing.test.ts` (29 tests, 29 pass). Before the change the same request gets no reply within 5 s: log, `Measured:` 2026-12-27.
- A push `origin` refuses arrives later without another write: `test/board-outgoing.test.ts`, "a push origin refuses is tried again"; before the change it is still only local after 20 s: log, `Measured:` 2026-12-27.
- A killed board process ends with the click once on the record, at seven points: `test/board-outgoing-kill.test.ts` (7 tests, 7 pass). Known bad case: with the `Braid-Click` lookup switched off 4 of the 7 fail, the one after the local commit among them: log, `Measured:` 2026-12-27.
- The other failure modes (lost reply and hidden page, offline with five clicks, a push cut off, somebody answering first online and offline, an answer and its change, two boards, unreadable files, the lock held over a minute): one test each in `test/board-outgoing.test.ts`.
- Changing and replacing an answer on a served board, the log without an answer's text, a superseded click after a restart, a write that failed after its commit, two boards and one replaced click, the plain read for the board's acts, and a folder without Git: `test/board-outgoing.test.ts`; each of these tests fails at 1d1282a5: log, `Measured:` 2026-12-27.
- Two boards on one project (a click the other one recorded and couldn't push is neither replaced nor taken back; one it took back isn't shown as out), a failed try followed by a second answer, and a disk that refuses half of a replacement: `test/board-outgoing.test.ts`; each fails at 6215be20: log, `Measured:` 2026-12-27.
- A change after one that came back, while the first answer still waits for its agent, is saved; a click that goes out while it is being taken back is reported as sent: `test/board-outgoing.test.ts`; both fail at 3bfc963e: log, `Measured:` 2026-12-27.
- Six states of a first answer × second answer, change, take back and close × its own and another board: what the user gets, no click recorded twice, no agent told twice, no answer lost: `test/board-outgoing-table.test.ts` (6 tests with 48 cases, 6 pass); the table is in the log, `Measured:` 2026-12-27.
- `/api/all`, the counts and the notifier, with a saved click and one that came back: `test/board-outgoing.test.ts`, "every page, count and push".
- The changed existing tests pass: `board-loop` 15, `readiness` 17 and `board-projects` 14 (red in CI's first run), `board-answer` 7, `board-answer-refused` 7, `board-async` 5, `board-sends` 7, `board-tap` 16.
- The red line shows at desktop and phone width and ✕ removes it: a board over a temporary repository in a headless browser, 2026-12-27.

## Assumed or not checked

- The full suites on Windows and Ubuntu: not run here; CI on the PR's head proves them.
- `braid board service stop` and `restart` with the real Scheduled Task: not tried, the brief forbids it. inferred: the console's end now waits for `settle()` (at most 10 s) and the command waits longer than that; Windows itself may end a process sooner after its console closes, and the click then goes out at the next start, as after a kill.
- The time from a press in a real browser to "recorded": not measured; the server's reply is.
