# 0093/B: Public record text is refused when it names private details

Partial: steps 1 and 2 of the plan are done. Step 3, the commands in `src/commands/requests.ts`, waits for 0194/B (Changed and late answers) to be in `main`, as the brief's build order says.

## What changed

- `src/braids/private-text.ts` is the one check. `privateIn` gives each kind with the words it found; `checkPublicText` refuses named fields before anything is written, with the words, what to write instead and what didn't happen. It moved out of `holds.ts`.
- Text entry points that refuse now are in the table below. `braid drop --why` had a weaker check (paths only). `braid wait --for pm` cleaned its text silently; it refuses now.
- A name next to a hyphen is refused. Paths that start with `~`, loopback and any-address pass, and so does a `:19` line reference, which the hold check read as IPv6.
- The board: a refused answer is a plain refusal (400) with the reason under the box, and the typed text is still in the box, also after the card is closed or the page reloaded. A refused Hold on the board no longer starts with "The board couldn't do it".
- `test/banned-words.test.ts` also finds URL-encoded home paths and folder names joined with dashes.
- The braid and braid-reviewer skills are reworded as the brief says. The worker skill already said the same and is unchanged.

## Text entry points

Found with `grep -rnE "(openRequest|openUniqueAsync|recordEnded|endRequest|closeRequest|addEvent|forwardRequest|setContext|liftQueue|recordEvent|recordDone|editQueue|editHold|editAutonomy|writeInbox|writeSnooze|letRun|holdBraid|holdAll|setPause)(Async)?\(" src`: every caller of a record branch write, then where its text comes from.

| Entry | Branch | State |
| --- | --- | --- |
| `braid hold`, `pause --hold`, Hold all, the board's Hold: words, waits-for | `braid-requests`, `pm/<slug>` | refused (as before, now with the words) |
| `braid drop --why`, also from the board | `braid-requests` | refused |
| `braid accept --review` | `braid-requests` | refused (not in the brief's list) |
| `braid wait <n> "<what>" --for pm`, the old `braid queue` form | `pm/<slug>` (commit subject) | refused |
| `braid note`: text, `--ref` | `braid-inbox` | refused |
| `braid inbox drop --why` | `braid-inbox` | refused |
| the board's typed answer | `braid-requests` | refused |
| `braid ask`: text, options, context, `--key`; `braid wait` for a braid or a time | `braid-requests` | step 3 |
| `braid handover`: context | `braid-requests` | step 3 |
| `braid forward --note` | `braid-requests` | step 3 |
| `braid answer`: text, `--reason` | `braid-requests` | step 3 |
| `braid withdraw --why`, `braid eta` why | `braid-requests` | step 3 |
| `braid new` title and `--slug` | `braid-requests` | comes with 0191/A, whichever strand merges second |

No free text of the caller: `backlog`, `start`, `edit --status`, `queue`, `unqueue`, `snooze`, `programme close`, `programme autonomy`, `launch` (ids, times, preset names and fixed words). The board's own writes (cleanup, T3 questions, wakes, reminders, go texts) are not checked.

## The run over the existing records

584 requests, 850 inbox entries, and the holds and moves: 5980 texts, about 4 s in all, the slowest text 33 ms.

| Kind | First run | After the fixes | Judged |
| --- | --- | --- | --- |
| Local path | 15 words | 15 words | 7 real paths, 8 made-up example paths; all are paths by shape, accepted |
| User or host name | 0 | 0 | no false hit, so the hyphen rule stays |
| Tailscale name | 0 | 0 | |
| IP address | 19 words | 2 words | 17 false: line references, loopback, any-address, fixed. Left: 1 public address range (a false hit, accepted) and 1 made-up address |

13 records hold a text that would be refused today.

## Validation

The gate and the tests are under Verified. Tests chosen by hand: the picker suggests every test, because `src/cli.ts`, the web files and `main`'s own changes since the base count as shared. Kept: the two new tests, and those that cover a changed file (holds, drop, scrub, home paths, answers and sends, the inbox, the line, accept, programme holds, the questions panel) and the process budget.

## Docs

Updated: `docs/braids-format.md` (new section "Public text", with the limit that only this machine's names are known; lifecycle, holds, drop), `docs/cli.md`, `docs/board.md`, `docs/decisions.md` (D0093.1, new D0093.2, D0158.1), the help text in `src/cli.ts`. Unchanged and still true: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. Step 3 adds its commands to "Public text", `docs/cli.md` and the help text.

## Open

- Step 3: the check in `src/commands/requests.ts` with a test per command, after merging `main` with 0194/B. If 0194/B adds a new way to change an answer on the board or by command, that text is an entry point too.

For later items: none

Needs the user: none

## Impact

- components: every caller of the hold check (`holdBraid`, `holdAll`, `holdProgramme`), and `privateIn`, which now returns a list and not a word or null; 0191/A has to call it that way. `scrub` keeps its behaviour (its tests pass unchanged). Found with a search for `privateIn|checkHoldText|HoldTextError|machineNames|scrub|localPrefixes`.
- data: new texts only. Records already written load, forward and close as before.
- docs: the docs above.
- client communication: running coordinators and PMs hear of the skill rewording after the merge into `main`; agents that wrote a path in a note or a drop reason now get a refusal.

## Verified

- The worker gate passes on the chosen set: `npm run verify -- -Tests` with 15 files, exit 0, 190 tests, 190 pass, 0 fail, 1103 s on the busy PC.
- The process budget holds: `test/process-budget.test.ts` is unchanged and in that run.
- The new tests catch a missing check: with `checkPublicText` made to do nothing in `dist/`, `test/private-text.test.ts` (commands) and both page tests of `test/board-answer-refused.test.ts` fail; restored, they pass.
- Each wired command refuses every kind and writes nothing: `test/private-text.test.ts`, "every command of the inbox, the moves, …" compares every branch tip of the remote before and after.
- A typed answer is not lost: `test/board-answer-refused.test.ts` with the page's own card and send against a real board server.
- An old record with a planted path forwards and closes, and a board write that holds one goes through: `test/private-text.test.ts`, last test.
- The run over the records: the log's first `Found:` entry.

## Assumed or not checked

- assumed: the box behaves the same in a real browser; the page test renders the card and does not simulate typing (no DOM in the test setup).
- not checked: Linux; CI runs the full suite there.
