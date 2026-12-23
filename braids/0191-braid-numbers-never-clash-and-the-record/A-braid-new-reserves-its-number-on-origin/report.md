# 0191/A: braid new reserves its number on origin

## What changed

- `braid new` picks its number inside the record's write and pushes a `reserved` event (`at`, `thread`, `folder`) to `lifecycle/<number>.json` on `braid-requests` before it creates the folder. When another clone wrote first, the push is refused, the branch is fetched and the number picked again.
- A push that lost a race is redone for every write to a record branch, now also when someone else has just created the branch and in GitHub's wording (`cannot lock ref '…': is at … but expected …`, `cannot lock ref '…': reference already exists`). A lock file left on the server is no race. When a push is given up, the message keeps the server's own reason.
- Another Git process moving a ref of the same clone is no longer taken for "offline". The fetch is run again, up to five times, and only the record's own write decides whether `origin` can be reached. If the ref stays locked (a `.lock` file left behind), `braid new` stops with exit 1, names the lock and creates nothing.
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
- A ref that stays locked is an error, not a warning: `origin` is there, so an unreserved number would be the clash this item removes. The same error now comes from the other writes that can't keep a commit locally (those that must be pushed, and those made while a worktree has the branch checked out); all others keep it locally, as before.
- A worktree on `braid-requests` before its first commit (`switch --orphan`) no longer stops `braid new`; it took a few lines, so it is fixed here.
- `--related` naming the number the braid gets is still refused, now inside the pick. `--dep` on it now says the braid doesn't exist.
- The slug made from the title is checked as well as a given one. A host name with a hyphen is found in a slug too.
- `privateIn` returns every hit as `{ kind, words }`, the shape 0093/B uses. The hold's refusal text is unchanged.

## Size

About 270 added lines of product code and 440 of tests, against the 200 expected: the proofs ask for a forced race, three offline cases, a declined push and every reader, and the review added the lock collision and GitHub's wording. No scope was added.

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

- components: `braid new` (one more fetch and a push per run), `braid check`, and every write to `braid-requests`, `braid-inbox` and `pm/<slug>` through `writeBranchG`, which now also redoes a push refused because the branch was just created or in GitHub's wording, runs a fetch again that lost a local ref lock, and adds the server's reason to "the push was refused 5 times". The fetch of the record for reading (`fetchBranchG`) and `fetchProblem` (`braid new`, `braid strand new`) are run again in the same way. Callers of `writeBranch*` found by searching `src/`: `lifecycle.ts`, `planqueue.ts`, `requests.ts`, `pauses.ts`, `snoozes.ts`, `inbox/branch.ts`; none reads that refusal itself. `privateIn` has one other caller, `checkHoldText`.
- data: a new event kind in `lifecycle/<number>.json`. Readers of the events, found by searching for `.events` and `loadLifecycle`: the status rule, `accept`, `clean`, `times`, `start`, `edit`, the board and its wake look for kinds by name and ignore it; `stale.ts` and `holds.ts` counted any event as activity and now skip it.
- upgrade: existing lifecycle files read as before, and numbers from before have no event.
- docs: the pages above, and the help text of `new` and `--no-fetch`.
- client communication: running coordinators and PMs should know that `braid new` now pushes to the record, and that its warning means the number may clash. No skill changed.

## Verified

- Two numbers in a race between two clones, with and without an existing record branch: `test/reserve.test.ts`, forced through a `pre-push` hook and with two processes started together.
- A local lock collision never leads to an unreserved number: three tests, "another process of this clone holding the record's tracking ref…", force it during `git fetch --all`, during the record's own fetch, and seven times in a row across both. The clone's `git-upload-pack` is replaced by a script that moves origin's record and holds the ref's lock file during those fetches, so they must fail. All three fail on the build of ae44187b, with `isn't reserved on origin (… cannot lock ref …)`, and pass now.
- A lock file left on the ref stops the command and creates nothing: its test, which also fails on the build of ae44187b.
- The reviewer's duplicate check, `run/race.mjs` (three `braid new` at once, two in one clone and one in another, 8 rounds a trial, 6 trials, 144 runs per build):

  | Build | Unreserved runs | Numbers given twice | Failed runs |
  | --- | --- | --- | --- |
  | ae44187b (before) | 15, in 6 of 6 trials | 7, in 5 of 6 trials | 0 |
  | with the fix | 0 | 0 | 0 |

- GitHub's wording for a lost push race is matched, and a lock file on the server, a declining hook and a protected branch are not: a test on the literal status lines.
- An orphan worktree on the record branch, a second remote that is down, and the server's reason after five refusals: their tests in `test/reserve.test.ts`.
- The tests of the first round fail without the change: all 12 failed against the build of the branch's base; with only `reference already exists` taken out of the build, both tests without a record branch failed.
- Offline, no remote, `--no-fetch`, a declined push, a push refused five times, and two worktrees of a clone without a remote: the tests of those names in the same file, which check stderr, exit code and folders.
- Record commits waiting in a clone are neither dropped nor stranded: the declined-push test.
- Private titles and slugs are refused, the record's tip doesn't move and no folder appears: the test with made-up names. The titles and folder names of all 181 braids in `braids/` pass. Of the 525 items with strands, one strand title is a hit (a local path, `~/.braid/`, a false hit); strand titles aren't checked by this change.
- `braid check` warns for a number reserved for another folder and is silent for its holder and for an unreserved number: its test.
- A number that is only reserved shows nowhere: the last test compares `list`, `list --open`, `view`, `status`, `times`, `clean`, `check` and the board's card with and without the record. The existing lifecycle tests pass unchanged.
- Process counts: `test/process-budget.test.ts` passes with its numbers unchanged.
- The gate, `braid gate -- npm run verify -- -Tests <34 files>`, on the code as it stands: exit 0, 411 tests, 411 passed, 0 failed, 0 skipped, 24 minutes of tests on a busy machine. The picker suggested every test in the first round because `src/cli.ts` is a shared part. I ran the tests of the changed files and of everything that writes to a record branch or calls `braid new`. Eight files of the first round's 42 (all passed then: 459 tests) were dropped as not reached by the second round's changes: stored-statuses, stale-gone, trace-events, times, quiet-warnings, read-run-memo, check-changed, states. CI runs the full suite.
- Changed existing tests: `edit.test.ts` and `autonomy.test.ts` take the new warning out before they expect an empty stderr, and the failed-fetch test now covers `strand new`, since the brief changes `new`. `plan-queue.test.ts` allows the server's reason after "refused 5 times".

## Assumed or not checked

- assumed: a push that arrives but whose answer is lost leaves the number reserved for the folder that is then created. It follows from keeping the last pick; no test cuts the connection.
- inferred: a slug can't hold dots, slashes or colons, so an IP address or a Tailscale name written with hyphens (`203-0-113-7`) passes the slug check. Matching it would refuse version numbers.
- not checked: no run against GitHub was made; all runs used a local bare repository. GitHub's refusal lines are taken from the public reports the review names, and the second form (`cannot lock ref '…': reference already exists`) from the pattern of the first.
