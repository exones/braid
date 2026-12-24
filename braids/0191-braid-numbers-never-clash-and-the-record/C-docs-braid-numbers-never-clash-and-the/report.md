# Report: 0191/C

## What changed

- **The name.** Four skill files (`braid`: SKILL.md, `references/autonomy.md`, `references/workflow.md`; `braid-pm`: SKILL.md) and `AGENTS.md` say `braid-records`. Six words changed, nothing else. No skill has a sentence about picking numbers, so none was removed.
- **Renumbering.** `docs/braids-format.md` has a new section, "Renumbering one of two braids with the same number": which braid keeps the number, then seven steps: notes of all that is open, folder, ids, branches (with the stop Git makes when a strand branch has files of its own), status, requests, holds; and what stays under the old number. The notes come first because the old PRs close with their branches and a running board then withdraws what waits on them. The status comes before the requests because `braid start` closes the item's questions to the PM. "Numbers and their reservation" and `braid check`'s row in `docs/cli.md` link to it.
- **Decisions.** D0191.1 says what an offline number is; D0191.2 says why the branch moves by a merge and not a copy or a mirror, and that the old branch stays until the user says to delete it.
- **README:** `braid new` reserves its number on `origin` when it can be reached; an older CLI doesn't see what is written on `braid-records`.
- **What an older `braid` sees.** Several pages promised that an older `braid` reads a new hold or request. Since 0191/B it doesn't: it reads only `braid-requests`. Corrected in `docs/cli.md` (Hold all, Pauses), `docs/board.md` (T3 approvals, Hold all), D0180.5, and by one general sentence in `docs/braids-format.md`, "The request record", for the other notes on older versions there and in `docs/board.md`.
- **Who picks a number.** D34 had the coordinator check remote branches for taken numbers; it now says `braid new` picks and reserves it. The former rows of D34 and D0180.5 are in `docs/decisions-history.md`.
- **A name.** `docs/development.md` said "both record branches"; it now names `braid-records` and `braid-inbox`, since the phrase could be read as the old and the new name.
- **Roadmap:** a line for 0191 with what isn't built.

## Why

Two plans in another project got one number on 2026-12-23 and one was renumbered by hand, with no written steps. The skills still named the old branch.

## Docs

| Doc | Result | How it was checked |
| --- | --- | --- |
| `README.md` | updated | read in full |
| `docs/getting-started.md` | unchanged (0191/B wrote the move) | read in full |
| `docs/braids-format.md` | updated | read in full |
| `docs/cli.md` | updated | read in full |
| `docs/board.md` | updated | read in full |
| `docs/development.md` | updated | read in full |
| `docs/decisions.md` | updated | read in full |
| `docs/decisions-history.md` | updated: two former rows, two log lines | its rules and the 0191 lines; the rest is history |
| `docs/roadmap.md` | updated | read in full |
| `docs/autonomy.md`, `docs/agents-md.md`, `docs/npm-distribution.md` | unchanged | read in full |
| Help text (`src/cli.ts`) | unchanged | `new`, `edit` and a search for the old name |

Statements about the move in getting started, and the test in `test/record-move.test.ts` or `test/reserve.test.ts` that shows each:

| Statement | Test |
| --- | --- |
| The first write moves the project; the new branch starts where the old one ends; the old one stays | "a project with braid-requests moves with its first write" |
| Late commits on the old branch are read at once and taken in by the next write, with a warning | "a late commit on the old branch is read after a fetch" and "nothing is lost when an older braid writes the old branch" |
| Going back is one push, refused while a late commit isn't taken in; updating again is the same move | "going back is one push" |
| braid never deletes the old branch | "braid never writes or deletes the old branch" |
| braid needs no change once it is deleted | "what an offline merge took in is kept when it is redone … after the old branch is gone everywhere" |
| A server rule that refuses the new name keeps the writes local, with a warning | "a declined push and one refused five times create the braid and say so" |

Decisions: a merged item of a renumbered braid keeps a `Done` written by hand in its brief, because no command can record it: `braid edit --status Done` wants a merged PR for the new id. The steps name it as the exception.

For later items:

- `braid status` and `braid hold` print a hold's words and holder but not its `--waits-for`; only the board and the record show it.
- A command that renumbers a braid would replace seven manual steps, of which asking the requests again is the easiest to get wrong. Nobody asked for one; the roadmap lists it as not built.

Needs the user: process: the new branch name in four skill files and `AGENTS.md`, covered by the plan the user approved; it reaches `main` only with the braid's final PR, which the user merges.

## Impact

- components: the `braid` and `braid-pm` skills, the branch name only.
- install: the skills change, so `scripts/Install-Skills.ps1` runs again after the merge into `main`.
- docs: the pages above.
- client communication: running coordinators and PMs hear of the new branch name together with 0191/B's news.

## Verified

- No instruction names the old branch: `git grep -n braid-requests -- ':!braids' ':!epics'` leaves
  - `docs/braids-format.md:216`, `docs/getting-started.md:42-46`, `docs/decisions.md` (D0191.2, D0180.5), `docs/cli.md:42`, `docs/board.md:273`: the text about the move and about going back;
  - `docs/decisions-history.md`: history, as decided then;
  - `src/braids/requests.ts:68`: the constant with the old name, which the move reads;
  - `scripts/make-braid-fixture.mjs`, 3 lines: the fixture's old branch;
  - `test/record-move.test.ts` and `test/requests-record.test.ts`: the tests of the move; `test/requests.test.ts:11`: the name of a temp folder.
- The renumbering steps work: `run/renumber.mjs`, output in `run/renumber-output.txt`, exit 0. Two clones of a local bare `origin`, both with a plan numbered 0001. The unreserved one had a started strand whose branch holds its own report, log and `run/` file, a finished strand, a user's hold with `--waits-for`, two braids depending on it (one on its own branch), and seven requests: a strand's decision with options and stop case, one to the PM that the PM forwarded with a note, one by the PM (snoozed), another braid's wait with `--done-when braid:0001` and an estimate, one with `--before-start`, another braid's question with `--done-when pr:7`, and a started strand's question to the PM. The later steps work only from the notes taken first. The script fails unless:
  - the merge into the strand branch stops with `CONFLICT (file location)`, and after `git add` and the commit the report, log and `run/` file are in the new folder and the old one is gone;
  - `--dep` on the new number is refused on the other braid's branch before the merge and taken after it;
  - `braid requests <name>` prints each new request with the same kind, text, options, context, asker, addressee, condition, stop case, thread, estimate and `before start` as the notes, but for the braid's and the PR's number, and the snooze ends at the same time;
  - a question to the PM asked before `braid start` is closed by it (the reason for the order);
  - the hold's words, holder, `--waits-for` and thread are the same on both numbers;
  - `braid check` is OK in both clones and with both plans in one tree, and each request shows under its own item.
- The started strand reads Working under the new id and Planned under the old one: the lists in the same output.
- Every flag and stored field of a request and a hold has its place in the steps (5 status, 6 requests, 7 holds), or a reason why not. Flags read in `askCommand`, `handoverCommand`, `etaCommand` and `forwardCommand` (`src/commands/requests.ts`), `src/commands/waitfor.ts`, `src/commands/queue.ts` and `src/commands/pauses.ts`; fields in `RecordFile` and `RequestEvent` (`src/braids/requests.ts`), `PublicHold` and `HoldEvent` (`src/braids/holdrecord.ts`) and `src/braids/snooze.ts`.

  | Flag | Stored as | Where it goes |
  | --- | --- | --- |
  | `ask <id>`, `wait <id>`, `handover <id>` | `item` | step 6: the new number, a strand's its strand |
  | `ask` text or `--file`; `wait` text or `--file` | `text` | step 6, the same |
  | `--context`, `--context-file` (`ask`, `handover`) | `context` | step 6, the same |
  | `--option` | `options` | step 6, the same, in order |
  | `--kind` | `kind` | step 6, named |
  | `--key` | `key` | step 6; printed as `stop case` |
  | `--thread` (all three) | `thread` | step 6, named: the request's, not yours |
  | `--by pm` (`ask`) | `by` | step 6; printed as `asked by the PM` |
  | `--to user\|pm\|<braid>\|self`; `wait --for <braid>` | `to` | step 6; 0005 becomes 0006 |
  | none | `pm` | comes from the brief's `PM-run` line, which moves with the folder |
  | `--done-when answered\|time:`; `wait --until` | `doneWhen` | step 6, the same |
  | `--done-when braid:0005`; `wait --for 0005` | `doneWhen` | step 6: `braid:0006` |
  | `--done-when pr:<old>` | `doneWhen` | step 6: `pr:<new>` |
  | `handover --head` | `pr`, `head`, `doneWhen` | step 6: a new handover, for the PR opened again |
  | `--about` | `about` on the `opened` event | step 6: 0006 |
  | `--before-start` | `beforeStart` on the `opened` event | step 6, named |
  | `braid forward --note` | `forwarded` event | step 6: asked `--to pm`, then forwarded again |
  | `braid eta <time> "<why>" --by` | `eta` and its event | step 6: given again |
  | `braid snooze --until` | `snoozes/<code>.json` | step 6: given again; the board's `told` events are history |
  | `wait --for pm --at` | the plan's `queue:` line | step 7: the PM changes the line |
  | `wait --lift`, `--by` with it | `met` event | ends a wait; nothing to carry over |
  | none | `queue` | only on records from before 0171; no command writes it, the wait for the PM's go is the plan's line now |
  | none | `code`, `words` | new: the new name |
  | none | `answered`, `withdrawn`, `met`, `reminded` events | history; they stay under the old number |
  | none | `doneWhen: t3:…` | the running board opens and closes these itself |
  | `hold "<words>"` | `words` | step 7 |
  | `hold --thread` | `thread` | step 7 |
  | `hold --by` | `who` (and `by`, which follows from it) | step 7, named |
  | `hold --waits-for` | `waitsFor` | step 7 |
  | `hold --programme`, `--all` | the plan's `hold:` line, `holds/all.json` | not the braid's own: they cover 0006 by themselves |
  | none | `programme`, `all`, `heldAll` | marks of a programme's hold and Hold all, not the braid's own hold |
  | `release --only` | `despite`, `despiteAll` | step 5: done again, before the start |
  | none | `at`, `leaves`, a release (`hold: null`) | new time; history |

  A usage-limit pause isn't in the steps: it is one machine's record in `.braid/` of agents at work, and the steps are for a braid no agent works on.
- The steps also repair a tree in which both are merged: the second part of the same run, where `braid check` goes from exit 2 to OK.
- The run used the installed `braid`, which still writes `braid-requests`; that changes nothing in the steps. A copy without its dependencies ran in a scratch home without `t3` and `gh`, so it reached no T3 data, sign-in or GitHub.
- The merge of `main` (7153ab87) into the braid branch passes CI: run 51491522469 on 61801b76, the first whose tests ran on it, is green on both systems. Ubuntu: 2456 tests, 2452 passed, 0 failed, 4 skipped; Pester 193 passed. Windows: 2456 tests, 2455 passed, 0 failed, 1 skipped; Pester 195 passed.
- The skills are no longer: `wc -lw` before and after.

  | File | Before (lines, words) | After |
  | --- | --- | --- |
  | `.agents/skills/braid/SKILL.md` | 237, 8376 | 237, 8376 |
  | `.agents/skills/braid/references/autonomy.md` | 57, 904 | 57, 904 |
  | `.agents/skills/braid/references/workflow.md` | 115, 2480 | 115, 2480 |
  | `.agents/skills/braid-pm/SKILL.md` | 171, 5160 | 171, 5160 |
  | `AGENTS.md` | 52, 769 | 52, 769 |

- `braid check` on this branch: OK.
- No carriage return or trailing whitespace in the item's files, which had stopped CI's docs gate on the first runs: `git grep -lIP '\r|[ \t]$' -- braids/0191-*/C-*` finds nothing.

## Assumed or not checked

- not checked: CI on this PR's last push; it was running when this was written. After 61801b76 only docs and this item's folder changed. No test, gate or build ran locally, as ordered.
- not checked: what needs GitHub, T3 or a programme: a PR closed with its branch and opened again, a running board that withdraws what waits on it (read in `conditionEnding` and `voided`, `src/braids/requests.ts`; the run had `pr:7` and `pr:9` without PRs behind them), a handover for the new PR, `--about`, `braid release --only`, and the PM's plan rows and line. Nor a timed wait asked again, or `braid backlog` and `braid drop` under the new number.
- inferred: an older `braid` doesn't read `braid-records`: its code knows only the old name (0191/B's report and `src/braids/requests.ts` before it); no older version was run against a moved project here.
- assumed: GitHub closes an open PR when its head branch is deleted.
- inferred: a finished strand reads Done from its brief also when GitHub can be read. The scratch run had no GitHub; the status rule in `docs/braids-format.md` ("Lifecycle") says so for an item with no PR found.
