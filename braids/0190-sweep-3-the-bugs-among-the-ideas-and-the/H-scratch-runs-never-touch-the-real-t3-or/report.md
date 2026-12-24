# 0190/H report: scratch runs never touch the real T3 or its sign-in

## What changed

One environment variable, `BRAID_T3`, read in one place (`src/t3/switch.ts`):

| Value | Secret store | T3 over MCP | `t3` process |
| --- | --- | --- | --- |
| not set, or empty | braid's entry, as before | as before | as before |
| `off` | never opened | never | never |
| `own:<name>` | the setup's own entry, `braid-scratch-<name>` | only with a sign-in made under that name | never |
| anything else | as `off` | never | never |

- `keyringStore` (`src/t3/secret.ts`) asks it before it loads the keyring library. Every sign-in and MCP client of the CLI and the board starts there.
- The `t3` runner (`src/board/t3.ts`) starts nothing while it is set, and the read says `T3 could not be read (T3 is off here (BRAID_T3=off))`. `next`, `status` and `start` go on with that note; `accept` refuses, as for any T3 it can't read.
- `braid t3 logout` in a scratch setup leaves braid's own entry alone. `braid t3 login` needs `--url` there, and the board's button refuses to start a sign-in: braid doesn't pick this computer's T3 for a scratch setup.
- `braid t3 status` and the board's start print what the switch does. The board's T3 button is faint with `off`. The board's `open` action opens no `t3code:` link.
- The value is never printed when braid doesn't understand it, so a token put there by mistake isn't repeated.

| Entry | Result | Commit |
| --- | --- | --- |
| 2026-11-28-ay1m, Scratch runs can use their own T3 sign-in entry | fixed: `own:<name>` | 082dab0ed; tests 1f70a82f1, a8b508dce; docs bf4bd22af |
| 2026-12-22-qg04(1), One switch keeps scratch runs away from real T3 | fixed: `off`, for the commands and the board, and the recipe | 082dab0ed; tests 1f70a82f1; docs bf4bd22af |
| 2026-12-22-uw7l, Test that accepting work uses the fast T3 read | test added | 9a02a31e0 |
| 2026-12-22-6ubw, Check both ways of reading T3 agree | tests added; they agree, so nothing in `src/t3/read.ts` changed | 9a02a31e0, a8b508dce |
| 2026-12-23-ted0, A test of the restarted board's owed go failed on Windows (taken in later) | test made steady; the cause is inferred, see "The random red" | 6c02358de |

Checked against a7a7a94f first: `main` had fixed none of the four.

After the review (PR comment 8015007279, nothing blocking), its three suggestions, in 5a64d40f9:

- `test/support/git-pin.ts` unsets `BRAID_T3` for every test file and what it spawns, so a shell set up by the recipe runs the same tests.
- `docs/board.md` says what the T3 button's words mean on a scratch board with an entry of its own: it reads nothing from T3 until `braid t3 login --url <that T3>`. The page itself is unchanged (see "For later items").
- `docs/development.md` no longer says "Open thread opens nothing": braid's own `open` action is refused, and the page's own links to a thread still open T3. What the links do is unchanged.

The branch also holds, through merge commits:

- 5bf7646eb (0190/N, and `main` with 0093), in 631ca4852; `docs/decisions.md` and `docs/decisions-history.md` keep both sides. Nothing it brings in reaches T3 or the sign-in by a new way.
- 61f38985b (the braid branch with `main` at ed6c47266: 0097/O and 0197), in 919a9de74. `test/t3-cli-signed-read.test.ts` keeps both sides' tests. The both-ways test now names a braid for the whole read, as `braid status` does: over the sign-in, 0097/O asks by id about a recorded thread that no list names only when it is the command's own; the command line asks about every one.

0097/O adds one new path to the sign-in: `braid list --open` reads T3 over it first (`readThreads`). It opens the store through `keyringStore`, so the switch decides before the secret is read, and its fallback is the same `t3` runner. No product code had to change; the tests in `test/t3-switch.test.ts` now cover this read with the switch unset, off and with an own entry (0b737cb9b).

### The random red (2026-12-23-ted0)

`test/board-release-last-word.test.ts`, "finding 2: the board's Go, killed after it is recorded …", failed twice on Windows with an empty last text. Inferred cause, not reproduced: the killed release leaves its `claim` with its process id, `busy` (`src/braids/pauses.ts`) counts it while any process has that id, for up to 10 minutes, and Windows had given the id to another process. The restarted board then leaves the go for later.

- Only the test changed. The leftover claims must be there, for both threads, and get a process id that no process has, before the board or a second release goes on. This holds for every test that kills a release at its first send.
- The test that kills a board while its hold text is on its way has the same weakness through the `flight` mark, and gets the same treatment.
- When the restarted board's last text is wrong, the failure now shows the board's warnings. A plan, a hold file or a Git read that failed for a moment would also leave the text empty, and until now nothing would have shown it. That it was the same test both times, though its neighbours leave the same claim, is not explained by this cause.

## Why

A scratch home doesn't isolate the OS secret store or a `t3` on the PATH. A live check could delete the user's sign-in or read their T3.

## Validation

`npm run typecheck` here, everything else in CI. The tests use a stand-in keyring library (installed for the whole process and checked before any braid module of the test runs), a stand-in `t3` in the scratch home and a mock T3 on 127.0.0.1. Nothing ran against the real T3, its sign-in or the secret store.

The both-ways test feeds 30 threads and 10 records to the two reads: workers by folder and by title, waits, PR watches, subagent tasks, coordinators, an idea, checkers, reviewers, sprinters, archived and foreign threads. It compares the whole snapshot for six scopes, then the words of `status`, `next`, `accept` and `drop`. Two differences are by design and left out: only the sign-in tells when a turn began and the text of pending questions.

## Docs

- Updated: `docs/development.md` (the recipe), `docs/cli.md` (`braid t3 login`, `status`), `docs/board.md` (the button, the pointer), `docs/decisions.md` and `docs/decisions-history.md` (D0190.1).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the CLI's help text.

## Open

- A thread link on the page (at phone width, over Tailscale, in a few texts at any width) is followed by the browser, so the switch doesn't stop it. The recipe says so.
- T3's own files (usage caches, database), which braid only reads, are found through the home folder, `T3CODE_HOME` and `BRAID_T3_DB`, not through the switch. The recipe sets all of them.
- `braid board service` starts the board from Task Scheduler, which doesn't pass the variable on. The recipe says not to use it in a check.

For later items:
- With `own:<name>` and no working sign-in, the T3 button's tooltip and panel, and the board's fallback warnings in its console, say the board uses the t3 command line, which isn't so there. The page can't tell this case apart: it needs a new field in the sign-in data the board sends it, not only another text. Only a scratch board shows it.
- The skill text for the PM's live checks could name `BRAID_T3=off` (a skill change, so only with the user's go).

Needs the user: none

## Impact

- components: every way the CLI and the board reach T3. Searched `src` for `keyringStore`, `runT3`, `mcpClient(`, `defaultOrigin`, `openWithOs` and every `spawn` and `execFile`: the store is opened in `commands/t3.ts`, `commands/board.ts`, `commands/thread-check.ts` and `t3/live.ts`, all through `keyringStore`; `t3` is started in `board/t3.ts` only. With the variable unset each behaves as before.
- data: with `own:<name>`, a second entry in the OS secret store, removed by `braid t3 logout` under the same name. braid's entry keeps its name and shape.
- docs: the files above.

## Verified

- The worker gate, `npm run typecheck`: exit 0 on the code of 6c02358de (the second merge and this round's tests). It runs no tests.
- Neither merge adds a way around the switch. 5bf7646eb: its added lines in `src` hold no `spawn`, `execFile`, `fetch(`, keyring or `runT3`. 61f38985b: its changes in `src/board/t3-mcp.ts`, `src/board/t3.ts`, `src/t3/live.ts`, `src/t3/read.ts`, `src/commands/braids.ts` and `src/commands/coordinate.ts` read in full; `keyringStore` is still the only way to the store, called from the same four files, and `src/board/t3.ts` the only place that starts `t3`.
- 0093's private data: a search of this PR's added lines for home folder paths, this computer's user and host name, Tailscale names and IP addresses finds only 127.0.0.1 and the repository's own GitHub address.
- Full suite, green on both systems, on a8b508dce, the code before the two merges and the later changes: [run 51467893382](https://github.com/exones/braid/actions/runs/51467893382), `verify:full`. Windows: 2364 tests, 2363 passed, 0 failed, 1 skipped; Pester 175 passed, 0 failed. Ubuntu: 2364 tests, 2360 passed, 0 failed, 4 skipped; Pester 173 passed, 0 failed, 2 skipped. The Completion boxes that need tests rest on this commit and on the probe below.
- Full suite on 4247d19cc, after the first merge: [run 51476565538](https://github.com/exones/braid/actions/runs/51476565538). Ubuntu green: 2385 tests, 2381 passed, 0 failed, 4 skipped; Pester 193 passed, 0 failed, 2 skipped. Windows red by the random red above alone: 2385 tests, 2383 passed, 1 failed, 1 skipped; Pester 195 passed, 0 failed.
- Unset or empty, nothing changes: `test/t3-switch.test.ts`, "unset or empty, braid opens its own entry, reads T3 over it and starts the t3 command line, as before". It also passes on the old code (the probe below).
- Set, no read, write or delete of braid's entry, no `t3` process and no MCP call to its T3: the five `BRAID_T3 …: no store, no MCP call, no t3 process` tests and "BRAID_T3 own:<name>: …" in the same file.
- `braid t3 logout` in a scratch setup: "braid t3 logout in a scratch setup leaves braid's sign-in in the store, with off and with an entry of its own". On the old code: `BRAID_T3=off: braid's entry was deleted`.
- Red on the old code: probe PR #754 (closed, its branch deleted), the tests of a8b508dce on `src/` of a7a7a94f, [run 51467901150](https://github.com/exones/braid/actions/runs/51467901150), Ubuntu: 2364 tests, 9 failed. Seven are the switch tests above.
- The other two failures show that the tests of 2026-12-22-uw7l and 2026-12-22-6ubw can fail. No product fault stood behind them, so the probe made one for each: `accept` without its default sign-in, and the branch left out of the signed-in read. "accept with no runner and no sign-in given …" and "the sign-in and the t3 command line give the same snapshot …" failed on them.
- "status, next, accept and drop say the same …" passed in that probe: none of those words depend on the branch. It has no red run.

## Assumed or not checked

- not checked: the full suite on the final code (the second merge and this round's tests). CI runs it on this push; that run is the proof for the final code.
- inferred: the cause of the random red, from the code. If it was another one, the next failure names the board's warnings.
- inferred: "BRAID_T3 of the shell reaches neither a test nor what it spawns" (`test/git-pin.test.ts`) fails on the old pin, which passed the variable through. It has no red run.
- not checked: a live scratch board or a real secret store under the switch. The brief and the coordinator's rules for this computer forbid it; the tests stand in for both.
- not checked: the probe on Windows. Its job was cancelled once Ubuntu's log was read.
- assumed: the real `t3 thread list` rows hold the fields the test gives them. The both-ways test uses the shapes of the existing mock (`test/fixtures/t3-mcp-mock.ts`).
- not checked: `braid board` as a whole with the switch. The tests cover its sign-in, its T3 read and Open thread, not its start.
