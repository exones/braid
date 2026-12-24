# 0093/B: Public record text is refused when it names private details

Done, all three steps of the plan. Every `braid` command that puts a caller's free text on a public record branch now refuses private details, except `braid new`, which gets the check with 0191/A (braid new reserves its number on origin). Code commit: 67266354 (review round 1 included), with the full suite green on Windows and Ubuntu; the commit after it changes only `braids/`.

## What changed

- `src/braids/private-text.ts` is the one check. `privateIn` gives each kind with the words it found; `checkPublicText` refuses named fields before anything is written, with the words, what to write instead and what didn't happen. It moved out of `holds.ts`.
- Text entry points that refuse now are in the table below. `braid drop --why` had a weaker check (paths only). `braid wait --for pm` cleaned its text silently; it refuses now.
- `src/commands/requests.ts`: ask, handover, forward, answer (also `--change`), withdraw and eta check their texts before anything is written; `braid wait` for a braid or a time goes through ask. A changed or late answer is checked on the board too, and since nothing is recorded, no wake is sent or owed for it.
- A path that starts with `~` passes, and the words inside it still go through the other checks (the PM's answer to hungry-feather-cjat). A name next to a hyphen is refused. The owner in the address of a GitHub repository passes, also when it is this machine's user name (`github.com/<owner>/<repo>` with or without `https://`, `api.github.com/repos/<owner>/<repo>`, `git@github.com:<owner>/<repo>`), and nowhere else in the link. A URL-encoded path into a home folder is refused: on a drive anyone's, else only this machine's user's. Loopback and any-address pass, and so does a `:19` line reference, which the hold check read as IPv6.
- The board: a refused answer is a plain refusal (400) with the reason under the box, and the typed text is still in the box, also after the card is closed or the page reloaded, and when the refusal comes after the card was opened again; what the user typed since is never replaced. A refused Drop reads "the reason would be published …" once, without the command's flag. A refused Hold on the board no longer starts with "The board couldn't do it".
- `test/banned-words.test.ts` also finds URL-encoded home paths and folder names joined with dashes.
- Three older tests asked to "install the runner", which is the user name on GitHub's Ubuntu machines; they say "build agent" now. What they check is the same.
- The braid and braid-reviewer skills are reworded as the brief says. The worker skill already said the same and is unchanged.

## Text entry points

Found with `grep -rnE "(openRequest|openUniqueAsync|recordEnded|endRequest|closeRequest|addEvent|forwardRequest|setContext|liftQueue|recordEvent|recordDone|editQueue|editHold|editAutonomy|writeInbox|writeSnooze|letRun|holdBraid|holdAll|setPause)(Async)?\(" src`: every caller of a record branch write, then where its text comes from. Searched again after the merge with 0194/B: the only new callers are the two writes of a changed answer, one on the command line and one on the board.

| Entry | Branch | State |
| --- | --- | --- |
| `braid hold`, `pause --hold`, Hold all, the board's Hold: words, waits-for | `braid-requests`, `pm/<slug>` | refused (as before, now with the words) |
| `braid drop --why`, also from the board | `braid-requests` | refused |
| `braid accept --review` | `braid-requests` | refused (not in the brief's list) |
| `braid wait <n> "<what>" --for pm`, the old `braid queue` form | `pm/<slug>` (commit subject) | refused |
| `braid note`: text, `--ref` | `braid-inbox` | refused |
| `braid inbox drop --why` | `braid-inbox` | refused |
| the board's typed answer, first, changed or late | `braid-requests` | refused |
| `braid ask`: text, options, context, `--key`; `braid wait` for a braid or a time | `braid-requests` | refused |
| `braid handover`: context | `braid-requests` | refused |
| `braid forward --note` | `braid-requests` | refused |
| `braid answer`: text (`--file` too), `--reason`; the same with `--change` | `braid-requests` | refused |
| `braid withdraw --why`, `braid eta` why | `braid-requests` | refused |
| `braid new` title and `--slug` | `braid-requests` | not checked here; 0191/A brings it |

No free text of the caller: `ask --done-when` and `--about` (a number, a row or a time in a fixed form), `backlog`, `start`, `edit --status`, `queue`, `unqueue`, `snooze`, `programme close`, `programme autonomy`, `launch` (ids, times, preset names and fixed words). The board's own writes (cleanup, T3 questions, wakes, reminders, go texts) are not checked.

## The run over the existing records

584 requests, 850 inbox entries, and the holds and moves: 5980 texts, about 4 s in all, the slowest text 33 ms.

| Kind | First run | After the fixes | Judged |
| --- | --- | --- | --- |
| Local path | 15 words | 15 words | 7 real paths, 8 made-up example paths; all are paths by shape, accepted |
| User or host name | 0 | 0 | no false hit, so the hyphen rule stays |
| Tailscale name | 0 | 0 | |
| IP address | 19 words | 2 words | 17 false: line references, loopback, any-address, fixed. Left: 1 public address range (a false hit, accepted) and 1 made-up address |

13 records hold a text that would be refused today.

Counted before step 3. Review round 1 changed the check since: the GitHub owner can only lower the counts, and a search of the three record branches for URL-encoded home paths gives 0 lines. The run could not show the GitHub owner's refusal here, because on this PC the user name differs from the owner's.

## Inbox entry 2026-12-23-gtui

Covered: both kinds it names (a local path, a user name), for `braid answer` and `--change`, on the command line and on the board, with the reason shown, nothing written and no wake. The commands it asks to check (`ask`, `withdraw`, `forward`, `note`) refuse too. Its open question is decided by the brief: refuse, not clean. Left: earlier answers that already hold such text stay on the record; cleaning them is out of this strand's scope. The entry can be closed when this is merged, unless that cleaning is wanted.

## Validation

CI ran the full suite on the final code (under Verified). Its second wait ran as `gh run watch`, because GitHub's GraphQL limit, which `braid pr wait` needs, was used up. The local worker gate ran only on the first part (the code of 1211a2208, head af8b1c8f3), not on the final code: the user stopped local tests on 2026-12-23. For the final code only `npm run typecheck` ran here, exit 0.

## Docs

Updated: `docs/braids-format.md` (new section "Public text", with the limit that only this machine's names are known; lifecycle, holds, drop), `docs/cli.md`, `docs/board.md`, `docs/decisions.md` (D0093.1, new D0093.2, D0158.1), the help text in `src/cli.ts`. Unchanged and still true: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. Step 3 completed "Public text", the rows of its commands in `docs/cli.md`, the help text, and the changed answers in `docs/board.md`.

## Open

- 0191/A also edits `docs/cli.md` and `docs/decisions.md`; whichever merges second solves that conflict.
- A user name that is an ordinary word makes every text with that word refused on that machine. That is the rule as decided; it showed up only on GitHub's Ubuntu machines.
- The board has no page for changing an answer yet, only the `answer` action. The page that comes has to keep a refused text in its box, as the first answer's box does.

For later items: none

Needs the user: none

## Impact

- components: every caller of the hold check (`holdBraid`, `holdAll`, `holdProgramme`), and `privateIn`, which now returns a list and not a word or null; 0191/A has to call it that way. `scrub` keeps its behaviour (its tests pass unchanged). Found with a search for `privateIn|checkHoldText|HoldTextError|machineNames|scrub|localPrefixes`.
- data: new texts only. Records already written load, forward and close as before.
- docs: the docs above.
- client communication: running coordinators and PMs hear of the skill rewording after the merge into `main`; agents that wrote a path in a note or a drop reason now get a refusal.

## Verified

- The full suite is green on the final code, 67266354012f44f3c7890f8dafd288db61e13351: `gh run watch 51432443781 --exit-status`, exit 0, and both jobs `success` at that commit. verify (windows-latest): 2113 tests, 2112 pass, 0 fail, 1 skipped, Pester 175 passed. verify (ubuntu-latest): 2113 tests, 2109 pass, 0 fail, 4 skipped, Pester 173 passed, 2 skipped.
- The GitHub owner passes in each form, and the bare name, the name later in the link, a profile link and look-alike hosts are refused; `accept --review` and `note --ref` take such a link: `test/private-text.test.ts`, in both CI jobs.
- A refused Drop on the board names the page's field, ends once and records nothing: `test/board-lane-moves.test.ts`, in both CI jobs.
- Every command in the table marked refused (the board's answer apart) refuses each kind, names the field and the words, says what to write instead, and no branch of the remote moves: `test/private-text.test.ts`, "every command that publishes a text …", in both CI jobs.
- A changed answer and a late one (after withdrawn, dismissed and met) are refused on the board and on the command line: the record's tip, the request and its owed wake stay the same and nothing is sent; clean words then go through, with the wake: `test/board-answer-refused.test.ts`, in both CI jobs.
- A lone option letter passes, also as a changed answer: the same file.
- Words inside a `~` path are still checked, and a full home path is refused: `test/private-text.test.ts`, "a path that starts with ~ passes …".
- A request write starts no more git processes: `test/process-budget.test.ts` is unchanged against the base (empty `git diff`) and passes in both CI jobs.
- The worker gate on the first part only: `npm run verify -- -Tests` with 15 files, exit 0, 190 tests, 190 pass, 0 fail, 1103 s.
- The tests of the first part catch a missing check: with `checkPublicText` made to do nothing in `dist/`, the command test and both page tests failed; restored, they passed.
- A typed answer is not lost: `test/board-answer-refused.test.ts` with the page's own card and send against a real board server.
- An old record with a planted path forwards and closes, and a board write that holds one goes through: `test/private-text.test.ts`, last test.
- The run over the records: the log's first `Found:` entry.

## Assumed or not checked

- inferred: the tests added in step 3 fail when the check is missing. Not shown, since that needs a local run. They go through the same `checkPublicText` as the first part, whose tests did fail without it, and each asserts a refusal that only the check gives. The live check of #709 also saw `main` record such an answer.
- assumed: the box behaves the same in a real browser; the page test renders the card and does not simulate typing (no DOM in the test setup). A refusal that comes while the card is open is tested on the function that picks the box's text (`boxText`), not on a mounted card.
- not covered: a URL-encoded home path without a drive that names someone else (`%2Fhome%2F<word>`) passes, because it can't be told from a route in a link; "Public text" says so.
- not checked: the installed CLI and board by hand.
