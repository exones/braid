---
id: '0196/C'
title: "braid news: news that needs no answer waits for the next turn"
status: Planned
labels: ["kind:story", "tier:M", "ask:architecture"]
dependencies: ['0196/A']
order: 30
---

## Goal

A coordinator leaves news that needs no answer where the PM reads it at its next turn, without waking the PM; several of one braid become one, the newest.

Expected size: about 300 lines in 8 files, a third of them tests.

## Start here

- 0196/A's report: the gate and the counts.
- `src/board/notices.ts`; `src/commands/notify.ts` (a small command with `--thread` and one line of text); how a `PM-run` line gives the PM's thread for `braid ask --to pm`; `src/board/signals.ts` (a small state file in `.braid/` of the main checkout).

## Change

- `braid news <braid> --file -|"<text>"` (new command): keeps the text for the braid's PM (its `PM-run` line), one entry per braid, a newer one replacing the older. Refused without a PM, with a line saying to use a message. It prints that nobody is woken.
- `braid news` alone, run by the PM (`--thread`, else the host's thread id): prints what is there for that thread, oldest first, and removes it.
- `.braid/news.json` in the main checkout, written atomically under a lock, never committed: local, so nothing in it is public.
- `src/board/notices.ts`: the board's next message to that thread carries the news under one line "News, no answer needed:", then removes it. If the thread gets none for 2 hours, the news goes alone, as one message, when nothing waits in the thread.
- Which of the board's own messages to a PM are only news (nothing to do after reading): list them in report.md with a yes or no each, and send those the same way. At least: the user's answer to a request the PM only forwarded, "a thread waits in T3", and a changed autonomy line.
- Shared: `noticeGate`, used by every step in the board's `wake` list.

## Already decided

- The skill lines that make coordinators use it are the user's to merge; the parent brief names them. Until then the command is there and unused.
- News is never a request: what needs an answer, a merge or a free slot stays a message or `braid ask`.
- The name `news`: `braid note` (the inbox) and `braid notify` (pushes) are taken.
- With no board running, the PM still reads it with `braid news`.
- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages.

## Out of scope

- Changing any skill. Coordinators' requests and handovers. Merging messages that other agents have already sent.

## Completion

- [ ] Two news of one braid leave one entry, the newer; two braids leave two; reading removes them
  Proof: command tests with a temporary folder, one with two writers at once: no entry is lost.
- [ ] News wakes nobody by itself for 2 hours, rides on the board's next message to that thread, and goes alone after 2 hours
  Proof: gate tests with a clock; a send that fails keeps the news.
- [ ] The board's own news-only messages are listed and go the same way
  Proof: the list in report.md; one test per changed sender, failing on main.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/cli.md, docs/board.md, docs/braids-format.md for the new file, and the CLI's help).
- [ ] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
