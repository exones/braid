# Report: 0191/C

## What changed

- **The name.** Four skill files (`braid`: SKILL.md, `references/autonomy.md`, `references/workflow.md`; `braid-pm`: SKILL.md) and `AGENTS.md` say `braid-records`. Six words changed, nothing else. No skill has a sentence about picking numbers, so none was removed.
- **Renumbering.** `docs/braids-format.md` has a new section, "Renumbering one of two braids with the same number": which braid keeps the number, then folder, ids, branches (with the stop Git makes when a strand branch has files of its own), requests and holds with everything they carry, status, and what stays under the old number. "Numbers and their reservation" and `braid check`'s row in `docs/cli.md` link to it.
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
- A command that renumbers a braid would replace six manual steps, of which asking the requests again is the easiest to get wrong. Nobody asked for one; the roadmap lists it as not built.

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
- The renumbering steps work: `run/renumber.mjs`, output in `run/renumber-output.txt`, exit 0. Two clones of a local bare `origin`, both with a plan numbered 0001. The unreserved one had a started strand whose branch holds its own report, log and `run/` file, a finished strand, a user's hold with `--waits-for`, two braids depending on it (one on its own branch), and four requests: a strand's decision with options and stop case, one to the PM, one by the PM (snoozed), and another braid's wait with `--done-when braid:0001`. The script fails unless:
  - the merge into the strand branch stops with `CONFLICT (file location)`, and after `git add` and the commit the report, log and `run/` file are in the new folder and the old one is gone;
  - `--dep` on the new number is refused on the other braid's branch before the merge and taken after it;
  - `braid requests <name>` prints each new request with the same kind, text, options, context, asker, addressee, condition, stop case and thread as the old one, but for the number;
  - the hold's words, holder, `--waits-for` and thread are the same on both numbers;
  - `braid check` is OK in both clones and with both plans in one tree, and each request shows under its own item.
- The started strand reads Working under the new id and Planned under the old one: the lists in the same output.
- The steps also repair a tree in which both are merged: the second part of the same run, where `braid check` goes from exit 2 to OK.
- The run used the installed `braid`, which still writes `braid-requests`; that changes nothing in the steps. A copy without its dependencies ran in a scratch home without `t3` and `gh`, so it reached no T3 data, sign-in or GitHub.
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

- not checked: CI on this PR's last push, and Windows on the one before. No test, gate or build ran locally, as ordered. CI run 51491522469 (61801b76, the first whose tests ran on the merge of `main`, 7153ab87, into the braid branch) is green on Ubuntu (2456 tests: 2452 passed, 4 skipped; Pester 193 passed); Windows was still running when this was written. After 61801b76 only docs and this item's folder changed.
- not checked: the steps that need GitHub or a programme: opening a PR again from the renamed branch, a handover under the new number, `--about`, a forward made again, and the PM's plan rows. Nor asking a timed wait again. The flags are those of the commands' code.
- inferred: an older `braid` doesn't read `braid-records`: its code knows only the old name (0191/B's report and `src/braids/requests.ts` before it); no older version was run against a moved project here.
- assumed: GitHub closes an open PR when its head branch is deleted.
- inferred: a finished strand reads Done from its brief also when GitHub can be read. The scratch run had no GitHub; the status rule in `docs/braids-format.md` ("Lifecycle") says so for an item with no PR found.
