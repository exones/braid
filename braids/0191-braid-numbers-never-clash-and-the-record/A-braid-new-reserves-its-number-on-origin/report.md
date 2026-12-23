# 0191/A: braid new reserves its number on origin

## What changed

- `braid new` picks its number inside the record's write and pushes a `reserved` event (`at`, `thread`, `folder`) to `lifecycle/<number>.json` on `braid-requests` before it creates the folder. When another clone wrote first, the push is refused, the branch is fetched and the number picked again.
- A push that lost a race is redone for every write to a record branch, now also when someone else has just created the branch and in GitHub's wording (`cannot lock ref '…': is at … but expected …`, `cannot lock ref '…': reference already exists`). A lock file left on the server is no race. When a push is given up, the message keeps the server's own reason.
- A fetch that fails in this clone is no longer taken for "offline", whatever Git says: another process may be moving the ref or writing the same object. After the first failure `origin` is asked with `git ls-remote`. When it answers, the fetch is run again, up to five times with a short random wait between; if it still fails, `braid new` stops with exit 1, shows Git's own reason and creates nothing. When it doesn't answer, the clone is offline, as before. `refLocked`, which read Git's wording, is gone.
- When the number can't be reserved, the braid is created with exit 0, and one line on stderr says that it isn't reserved and why. `git fetch --all` failing no longer stops `braid new`; it still stops `braid strand new`.
- Picking and creating run under the record's lock, so two runs in one clone never clash, with or without a remote.
- A title or `--slug` that names a local path, this machine's user or host name, a Tailscale name or an IP address is refused before anything is reserved or created, with the words found.
- `braid check` warns when a braid folder's number is reserved for another folder.

## Why

Two people or agents planning at the same moment on two clones got the same number, and saw the clash only after both had merged (0188/B, case 1).

## Choices the brief didn't settle

- With `braid-requests` checked out in a worktree, the reservation is written on origin's tip and that worktree is left alone. Refusing would stop a plan that works today.
- After a refused or declined push the braid keeps the number picked last. If the push did arrive and only its answer was lost, that number is reserved for this very folder.
- When only `git fetch --all` fails (a second remote is down), the number is reserved all the same, and a warning says that a number used on a branch that wasn't fetched isn't seen.
- A fetch that keeps failing while `origin` answers is an error, not a warning, for every write that must reach `origin` (`braid new`, and the writes made while a worktree has the branch checked out). All other writes keep their commit locally, as before, and now say "git fetch failed, though origin answers" instead of "can't reach origin".
- With several remotes, `git fetch --all` is run again only when all of them answer, so a second remote that is down is waited for twice at most. When `origin` itself doesn't answer, `braid new` skips the record's own fetch: an offline run waits for two connections, as it did before.
- Only `braid new` and the writes ask whether `origin` answers. A read shows slightly older data after a failed fetch, and `braid strand new` stops on one whatever its cause, so for them the question would only be a second connection to wait for (about 21 s with an address that never answers).
- A worktree on `braid-requests` before its first commit (`switch --orphan`) no longer stops `braid new`; it took a few lines, so it is fixed here.
- `--related` naming the number the braid gets is still refused, now inside the pick. `--dep` on it now says the braid doesn't exist.
- The slug made from the title is checked as well as a given one. A host name with a hyphen is found in a slug too.
- `privateIn` returns every hit as `{ kind, words }`, the shape 0093/B uses. The hold's refusal text is unchanged.

## Size

About 330 added lines of product code and 520 of tests, against the 200 expected: the proofs ask for a forced race, three offline cases, a declined push and every reader, and the reviews added the failed local fetch and GitHub's wording. No scope was added.

## Docs

- Updated: `docs/cli.md`, `docs/braids-format.md` (a new section, "Numbers and their reservation"), `docs/decisions.md` (D0191.1 new, D0129.1 narrowed), `docs/decisions-history.md`, the help text in `src/cli.ts`.
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:

- 0093/B (Public record text is refused when it names private details): `checkPublicName` in `src/commands/edit.ts` is the one call to swap for its shared `checkPublicText`, by whichever strand merges second. Its rule should keep reading a slug's hyphens as spaces.
- The check takes `~/.braid/...` for a private path, although it names nobody. One existing strand title has it; 0093/B already lists this false hit.
- 0191/B (The record branch moves to braid-records by itself): `numberOfPath` and the texts of the two warnings name today's branch and folder.
- `braid gate` (0192, Agents share the machine): a gate whose own command only waits for another project's machine lock holds a slot all that time. It held one of the two for over 90 minutes here, and the free slot goes to whoever asks at the right moment, not to who waits longest.

Needs the user: none

## Impact

- components: `braid new` (one more fetch and a push per run), `braid check`, and every write to `braid-requests`, `braid-inbox` and `pm/<slug>` through `writeBranchG`, which now also redoes a push refused because the branch was just created or in GitHub's wording, runs a failed fetch again while `origin` answers, and adds the server's reason to "the push was refused 5 times". `git fetch --all` in `braid new` (`fetchProblem`) is run again in the same way. A fetch that works, or finds no such branch, starts no extra process there, and a failed one starts one `git ls-remote`. Reads of the record (`fetchBranch`, `fetchBranchAsync`), `braid strand new` and `braid list --open` (`fetchRemotes`) fetch once and ask nothing, as before this PR, so with `origin` away they wait for one connection. The callers of `fetchBranch` only read what is here afterwards, whatever the answer; the three that print it (`braid inbox`, `braid requests`, the board's inbox) say "can't fetch" or "could not fetch" with Git's reason, which holds in both cases, and the fetch cache keeps no failed answer. Callers of `writeBranch*` found by searching `src/`: `lifecycle.ts`, `planqueue.ts`, `requests.ts`, `pauses.ts`, `snoozes.ts`, `inbox/branch.ts`; none reads that refusal itself. `privateIn` has one other caller, `checkHoldText`.
- data: a new event kind in `lifecycle/<number>.json`. Readers of the events, found by searching for `.events` and `loadLifecycle`: the status rule, `accept`, `clean`, `times`, `start`, `edit`, the board and its wake look for kinds by name and ignore it; `stale.ts` and `holds.ts` counted any event as activity and now skip it.
- upgrade: existing lifecycle files read as before, and numbers from before have no event.
- docs: the pages above, and the help text of `new` and `--no-fetch`.
- client communication: running coordinators and PMs should know that `braid new` now pushes to the record, and that its warning means the number may clash. No skill changed.

## Verified

- Two numbers in a race between two clones, with and without an existing record branch: `test/reserve.test.ts`, forced through a `pre-push` hook and with two processes started together.
- A fetch that fails in this clone never leads to an unreserved number while `origin` answers: the tests "… while origin answers is no offline". The clone's `git-upload-pack` is replaced by a script that moves origin's record and puts a file in the way during chosen connections, so those fetches must fail: the ref's `.lock` file, or a file where the new commit's object needs its folder (not a ref lock; Git says `unable to create temporary file`). They cover `git fetch --all`, the record's own fetch, and seven failures in a row across both.
- The same failures for good: exit 1 with Git's reason, nothing reserved or created, a write that may stay local keeps its commit, and the board's non-blocking write gives the same answer.
- Both tests of the object failure before it clears, and the one where it stays, fail on the build of 9df3e948 with exit 0 and `isn't reserved on origin (can't reach origin (error: unable to create temporary file …))`. The ref lock tests fail there only on the new count of connections and the new wording; their fault was shown on ae44187b.
- Two plans in two worktrees of one clone, each on its own plan branch, neither committed nor pushed (the clash seen in another project on 2026-12-23): with `origin` reachable they get two numbers and both `reserved` events are on `origin` before any plan branch is; with `origin` unreachable they get two numbers too, and each run says that its number isn't reserved and why. Two tests; both also pass on the build of 9df3e948, so nothing had to be fixed.
- An offline `braid new` isn't slower beyond the noise of a busy machine, `run/offline.mjs`, the builds taking turns:

  | Origin | 9df3e948 | df3a6365 |
  | --- | --- | --- |
  | a missing folder, median of 5 | 14.1 s (12.4 to 31.9) | 12.4 s (8.8 to 19.4) |
  | a refused port, median of 5 | 15.5 s (14.2 to 26.6) | 14.4 s (10.8 to 28.5) |
  | an address that never answers, 1 run | 53.1 s | 63.1 s |

  In the last row both builds wait for two connections of about 21 s each; one run can't tell the other 10 s from noise.
- The reviewer's duplicate check, `run/race.mjs` (three `braid new` at once, two in one clone and one in another, 8 rounds a trial, 6 trials, 144 runs per build unless said):

  | Build | Unreserved runs | Numbers given twice | Failed runs |
  | --- | --- | --- | --- |
  | ae44187b (before) | 15, in 6 of 6 trials | 7, in 5 of 6 trials | 0 |
  | 9df3e948 | 0 | 0 | 0 |
  | df3a6365 | 0 | 0 | 0 |

- GitHub's wording for a lost push race is matched, and a lock file on the server, a declining hook and a protected branch are not: a test on the literal status lines.
- An orphan worktree on the record branch, a second remote that is down, and the server's reason after five refusals: their tests in `test/reserve.test.ts`.
- The tests of the first round fail without the change: all 12 failed against the build of the branch's base; with only `reference already exists` taken out of the build, both tests without a record branch failed.
- Offline, no remote, `--no-fetch`, a declined push, a push refused five times, and two worktrees of a clone without a remote: the tests of those names in the same file, which check stderr, exit code and folders.
- Record commits waiting in a clone are neither dropped nor stranded: the declined-push test.
- Private titles and slugs are refused, the record's tip doesn't move and no folder appears: the test with made-up names. The titles and folder names of all 181 braids in `braids/` pass. Of the 525 items with strands, one strand title is a hit (a local path, `~/.braid/`, a false hit); strand titles aren't checked by this change.
- `braid check` warns for a number reserved for another folder and is silent for its holder and for an unreserved number: its test.
- A number that is only reserved shows nowhere: the last test compares `list`, `list --open`, `view`, `status`, `times`, `clean`, `check` and the board's card with and without the record. The existing lifecycle tests pass unchanged.
- With `origin` away a read (`fetchBranch`, `fetchBranchAsync`) and the fetch of `braid strand new` and `braid list --open` start one `git fetch` and no `git ls-remote`, and the fetch of `braid new` one of each: the test "with origin away a read…" in `test/writing-reads.test.ts`, which counts the processes; it passed in the CI run below. A read after a fetch that fails while `origin` answers makes one connection too (`test/reserve.test.ts`).
- Process counts: `test/process-budget.test.ts` is unchanged and passed in the CI run below.
- CI on the final code (3d740e64), https://github.com/exones/braid/actions/runs/51332032538, both `verify` jobs green:

  | System | Node tests | Passed | Failed | Skipped | Pester passed | Pester failed | Pester skipped |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Windows | 2025 | 2024 | 0 | 1 | 152 | 0 | 0 |
  | Ubuntu | 2025 | 2021 | 0 | 4 | 150 | 0 | 2 |

- `npm run typecheck` on the final code: exit 0.
- Run locally on the product code of df3a6365, all passed: the 8 tests of a busy clone and of two worktrees above, and in `test/reserve.test.ts` offline, a declined and a five times refused push, a clone without a remote, a record worktree with and without a commit, `lostRace` and a second remote that is down; in `test/writing-reads.test.ts` the first `fetchBranch` test.
- The local gate last ran on 9df3e948, `braid gate -- npm run verify -- -Tests <34 files>`: exit 0, 411 tests, 411 passed, 0 failed, 0 skipped.
- Changed existing tests: `edit.test.ts` and `autonomy.test.ts` take the new warning out before they expect an empty stderr, and the failed-fetch test now covers `strand new`, since the brief changes `new`. `plan-queue.test.ts` allows the server's reason after "refused 5 times".

## Assumed or not checked

- not checked: the local worker gate on the code after 9df3e948. It waited about an hour for a slot and never started; then the user stopped local tests on this PC (2026-12-23). CI's full suite stands in for it.
- not checked: nothing was run locally on 3d740e64, which gives reads and `braid strand new` their one fetch back, except the typecheck. The race check, the offline timings and the runs against older builds above were made on df3a6365.
- inferred: those race counts and timings hold for 3d740e64 too. It changes no step of `braid new` or of the record's writes, only where the code of the fetch stands.
- inferred: a read with an address that never answers waits about 21 s less than on df3a6365. The number of connections is tested, the time isn't measured.
- assumed: a push that arrives but whose answer is lost leaves the number reserved for the folder that is then created. It follows from keeping the last pick; no test cuts the connection.
- inferred: a slug can't hold dots, slashes or colons, so an IP address or a Tailscale name written with hyphens (`203-0-113-7`) passes the slug check. Matching it would refuse version numbers.
- not checked: no run against GitHub was made; all runs used a local bare repository. GitHub's refusal lines are taken from the public reports the review names, and the second form (`cannot lock ref '…': reference already exists`) from the pattern of the first.
