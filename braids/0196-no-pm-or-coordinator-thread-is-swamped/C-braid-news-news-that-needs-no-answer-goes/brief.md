---
id: '0196/C'
title: "braid news: news that needs no answer goes to the worklist"
status: Planned
labels: ["kind:story", "tier:S", "ask:architecture"]
dependencies: ['0196/B']
order: 30
---

## Goal

A coordinator leaves news that needs no answer in the PM's worklist, without waking the PM; several of one braid become one, the newest.

Expected size: about 150 lines in 5 files, half of them tests.

## Start here

- 0196/B's report: the worklist file, its command and the board's one message. How a `PM-run` line gives the PM's thread for `braid ask --to pm`.

## Change

- `braid news <braid> --file -|"<text>"` (new command): an open entry of the sort `news` in the worklist of the braid's PM; a newer one of the braid marks the older `done`. Refused without a PM. It prints that nobody is woken, and how much open work the PM has.
- `braid worklist` lists news last, under its own heading.
- The board's next message to that thread names it ("and 3 news"). If none goes for 2 hours, one message goes when the thread is idle.
- The board's own messages to a PM that are only news go the same way. List them in report.md with a yes or no each; at least a user's answer to a request the PM only forwarded and "a thread waits in T3". A changed autonomy line stays a message that wakes the PM, in every case: the PM has to act on it (decided by the PM).
- A board message with the user's answer, dismissal or merge may pass a waiting worklist message (`src/board/userfirst.ts`; from the review of PR #759, sent by the coordinator). Any other message of the board's still can't be passed. Not counted in the expected size.

## Already decided

- The skill lines that make coordinators use it are the user's to merge; the parent brief names them. Until then the command is there and unused.
- News is never a request: what needs an answer, a merge or a free slot stays a message or `braid ask`.
- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

## Out of scope

- Changing any skill. Coordinators' requests and handovers.

## Completion

- [x] Two news of one braid leave one open entry, the newer; two braids leave two
  Proof: command tests, one with two writers at once.
- [x] News alone wakes nobody for 2 hours, is named in the board's next message, and goes alone after that
  Proof: tests with a clock.
- [x] The board's own news-only messages are listed and go the same way
  Proof: the list in report.md; one test per changed sender, failing on main.
- [x] A wake with the user's answer passes a worklist message, and stays behind a pause
  Proof: a test with an agent's message, the worklist message, an agent's message and the wake; it fails without the change.
- [x] Only what is positively an agent's plain message is moved to a worklist
  Proof: a test with one message per field missing or unknown, none moved, and normal ones moved; it fails without the check.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/cli.md, docs/board.md and the help text).
- [x] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. News is one more entry in the worklist (`news: {about, since}`), never open work; the message for news alone counts as the worklist message.
2. The notice gate names unnamed news at the end of its message; the sweep sends one message after 2 hours, idle, none waiting.
3. The board's news-only notices carry `news` to the gate, which writes them for a PM thread the sweep watches.
4. Tests in `test/worklist.test.ts`; then docs, report, PR.
