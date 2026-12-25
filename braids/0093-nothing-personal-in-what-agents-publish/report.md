braid's agents no longer publish personal or private data unnoticed: a review blocks on it, a test fails on a path into the user's home folder, the current tree is clean, and the commands that write to the public record branches refuse it before anything is written.

- **0093/A, Skills, tree and test keep personal data out** (#673, in `main` since the early PR #677): the braid-reviewer skill's "Private data" check, one line each in braid-worker and braid, 81 past files cleaned, and the home folder path test.
- **0093/B, Public record text is refused when it names private details** (#697, in this PR): one check, `src/braids/private-text.ts`, in front of every command and board action that publishes the caller's text: ask, handover, forward, answer (also changed and late), withdraw, eta, the waits, hold, drop, note, inbox drop, `accept --review` and the board's answer, Hold and Drop. It finds local paths, this machine's user and host name, Tailscale names and IP addresses, names the field and the words, and says what to write instead. A refused answer stays in its box on the board.
- **0093/C, The decisions record says what a review blocks on**: D0093.1 follows the reviewer skill's wording, found by the review of this PR.
- **0093/D, braid new uses the one check for private details** (#739): `main` with 0191/A came in, `braid new` checks its title and `--slug` with this braid's check, and a question an agent asks in T3 that names a private detail is recorded as "The question names private details: read it in T3".
- **0093/E, The new test files import the git pin first** (#746): two test files follow a rule that came with `main` (#690), found by CI on this PR.

What stays open:
- The check knows only the names of the machine it runs on. Another person's or a client's name passes, so a passed check is no promise; the docs say so and the reviewer still looks.
- The page for changing an answer (0194/C) has to keep a refused text in its box.
- What the record branches already hold wasn't changed: 13 records hold a text that would be refused today. Cleaning them, like rewriting Git history, is out of scope; the history is the user's separate, open decision.
- Leftovers: 2026-12-23-lcqb (`braid edit --title` and `braid strand new` don't check a title), 2026-12-23-6ccz (two missing test cases for T3 questions), 2026-12-23-jocz (an address written with hyphens in `--slug` passes), 2026-12-22-no32 (CI's light check doesn't run the home path test), 2026-12-23-5ayo (a refused answer can vanish when the next press fails too), 2026-12-23-b7h7 (some unusual links to the user's own repositories are refused).
- The inbox entry 2026-12-23-gtui (private details in changed answers) is covered and can be closed after the merge.

Decisions: the user approved the plan of 0093/A (giant-magnet-suci, A). The PM approved 0093/B's boxes (funny-anchor-bsee, A) and that paths starting with `~` pass (hungry-feather-cjat, A), and let CI's full suite stand in for the local gate on 0093/B. It also brought the question an agent asks in T3 into this braid (leftover 2026-12-23-h1k6, taken). Own: the owner in a GitHub repository address passes, and a name next to a hyphen is refused; the others are in the strands' logs (`braid decisions 0093`).
For later items: none beyond the above.
Needs the user: process: the braid and braid-reviewer skills are reworded in this PR, so the merge into `main` is the user's.

## Impact

- components: the three braid skills; every command and board action that writes caller text to a record branch. `privateIn` moved to `src/braids/private-text.ts` and returns a list; 0191/A's caller, `braid new`, moved to it in 0093/D. A T3 question's request may now hold a neutral line.
- data: 81 past files have changed words, same line counts. Records already written load, forward and close as before.
- install: the changed skills and the new refusals reach this PC and other projects at the next `scripts/Install-Skills.ps1`.
- upgrade: no stored format changed.
- docs: `docs/braids-format.md` ("Public text"), `docs/cli.md`, `docs/board.md`, `docs/decisions.md` (D0093.1, D0093.2, D0158.1) and the help text, each in its strand's PR.
- client communication: after the merge the PM tells running coordinators and PMs that the commands now refuse such text, and about the reworded skill lines.

## Verified

- No identifier in the tree: the counting script on 1cd4d6aaa (this branch with `main` at 37b8a4660) gives 0 for hostname, home folder path, OS user name outside the public owner name, tailnet addresses, real name and git email. Two of the 45 tailnet device names have one hit each, read in 0093/A: a project name and a product name. A third hits only bytes inside binary files, as 0093/A found.
- 0093/A: its boxes and proofs are in [its report](A-skills-tree-and-test-keep-personal-data/report.md); review not blocking, https://github.com/exones/braid/pull/673#issuecomment-7972417670; the PM's live check of #677 passed.
- 0093/B: its boxes and proofs are in [its report](B-public-record-text-is-refused-when-it/report.md); the second review is not blocking, https://github.com/exones/braid/pull/697#issuecomment-8008947742; CI run 51432443781, the full suite on Windows and Ubuntu, 0 failures.
- 0093/C: [its report](C-the-decisions-record-says-what-a-review/report.md); review not blocking, https://github.com/exones/braid/pull/737#issuecomment-8010177782.
- 0093/D: [its report](D-braid-new-uses-the-one-check-for-private/report.md); review not blocking, https://github.com/exones/braid/pull/739#issuecomment-8011285231; CI run 51447635765, the full suite on Windows and Ubuntu, 2251 tests, 0 failures.
- 0093/E: [its report](E-the-new-test-files-import-the-git-pin/report.md); review not blocking, https://github.com/exones/braid/pull/746#issuecomment-8012581870; the full suite with `main` at 37b8a4660 on its code commit 9bb14d1d, Windows and Ubuntu, 2321 tests, 0 failures.

## Assumed or not checked

- not checked: a local test run on the final code of 0093/B to 0093/E. The user stopped local tests on 2026-12-23; CI ran the full suite instead.
- inferred: the tests added last in 0093/B and those of 0093/D fail when the check is missing; the reviews judged this by reading.
- not checked by hand: the installed CLI and the board with this version. The PM's live check of this PR covers it.
