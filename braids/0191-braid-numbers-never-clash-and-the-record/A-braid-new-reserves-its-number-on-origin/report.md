# 0191/A: braid new reserves its number on origin

## What changed

- `braid new` picks its number inside the record's write and pushes a `reserved` event (`at`, `thread`, `folder`) to `lifecycle/<number>.json` on `braid-requests` before it creates the folder. When another clone wrote first, the push is refused, the branch is fetched and the number picked again.
- A push refused because someone else has just created the branch (`reference already exists`) is now redone, for every write to a record branch.
- When the number can't be reserved, the braid is created with exit 0, and one line on stderr says that it isn't reserved and why. So a failed fetch no longer stops `braid new`; it still stops `braid strand new`.
- Picking and creating run under the record's lock, so two runs in one clone never clash, with or without a remote.
- A title or `--slug` that names a local path, this machine's user or host name, a Tailscale name or an IP address is refused before anything is reserved or created, with the words found.
- `braid check` warns when a braid folder's number is reserved for another folder.

## Why

Two people or agents planning at the same moment on two clones got the same number, and saw the clash only after both had merged (0188/B, case 1).

## Choices the brief didn't settle

- With `braid-requests` checked out in a worktree, the reservation is written on origin's tip and that worktree is left alone. Refusing would stop a plan that works today.
- After a refused or declined push the braid keeps the number picked last. If the push did arrive and only its answer was lost, that number is reserved for this very folder.
- A failed `git fetch --all` counts as offline, also when only a second remote is down: the branches' numbers are then unknown, so no reservation is tried.
- `--related` naming the number the braid gets is still refused, now inside the pick. `--dep` on it now says the braid doesn't exist.
- The slug made from the title is checked as well as a given one. A host name with a hyphen is found in a slug too.
- `privateIn` returns every hit as `{ kind, words }`, the shape 0093/B uses. The hold's refusal text is unchanged.

## Size

About 195 added lines of product code and 330 of tests, against the 200 expected: the proofs ask for a forced race, three offline cases, a declined push and every reader. No scope was added.

## Docs

- Updated: `docs/cli.md`, `docs/braids-format.md` (a new section, "Numbers and their reservation"), `docs/decisions.md` (D0191.1 new, D0129.1 narrowed), `docs/decisions-history.md`, the help text in `src/cli.ts`.
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:

- 0093/B (Public record text is refused when it names private details): `checkPublicName` in `src/commands/edit.ts` is the one call to swap for its shared `checkPublicText`, by whichever strand merges second. Its rule should keep reading a slug's hyphens as spaces.
- The check takes `~/.braid/...` for a private path, although it names nobody. One existing strand title has it; 0093/B already lists this false hit.
- 0191/B (The record branch moves to braid-records by itself): `numberOfPath` and the texts of the two warnings name today's branch and folder.

Needs the user: none

## Impact

- components: `braid new` (one more fetch and a push per run), `braid check`, and every write to `braid-requests`, `braid-inbox` and `pm/<slug>` through `writeBranchG`, which now also redoes `reference already exists`. Callers of `writeBranch*` found by searching `src/`: `lifecycle.ts`, `planqueue.ts`, `requests.ts`, `pauses.ts`, `snoozes.ts`, `inbox/branch.ts`; none reads that refusal itself. `privateIn` has one other caller, `checkHoldText`.
- data: a new event kind in `lifecycle/<number>.json`. Readers of the events, found by searching for `.events` and `loadLifecycle`: the status rule, `accept`, `clean`, `times`, `start`, `edit`, the board and its wake look for kinds by name and ignore it; `stale.ts` and `holds.ts` counted any event as activity and now skip it.
- upgrade: existing lifecycle files read as before, and numbers from before have no event.
- docs: the pages above, and the help text of `new` and `--no-fetch`.
- client communication: running coordinators and PMs should know that `braid new` now pushes to the record, and that its warning means the number may clash. No skill changed.

## Verified

- Two numbers in a race between two clones, with and without an existing record branch: `test/reserve.test.ts`, forced through a `pre-push` hook and with two processes started together.
- The tests fail without the change: all 12 in `test/reserve.test.ts` fail against the build of the branch's base; with only `reference already exists` taken out of the build, both tests without a record branch fail.
- Offline, no remote, `--no-fetch`, a declined push, a push refused five times, and two worktrees of a clone without a remote: the tests of those names in the same file, which check stderr, exit code and folders.
- Record commits waiting in a clone are neither dropped nor stranded: the declined-push test.
- Private titles and slugs are refused, the record's tip doesn't move and no folder appears: the test with made-up names. The titles and folder names of all 181 braids in `braids/` pass. Of the 525 items with strands, one strand title is a hit (a local path, `~/.braid/`, a false hit); strand titles aren't checked by this change.
- `braid check` warns for a number reserved for another folder and is silent for its holder and for an unreserved number: its test.
- A number that is only reserved shows nowhere: the last test compares `list`, `list --open`, `view`, `status`, `times`, `clean`, `check` and the board's card with and without the record. The existing lifecycle tests pass unchanged.
- Process counts: `test/process-budget.test.ts` passes with its numbers unchanged.
- The gate, `braid gate -- npm run verify -- -Tests <42 files>`: exit 0, 459 tests, 459 passed, 0 failed, 0 skipped, 23 minutes on a busy machine. The picker suggested every test because `src/cli.ts` is a shared part. I ran the tests of the changed files, those that call `braid new` or read the lifecycle, and heavy users of the record's writer (holds, plan queue, reviews, snoozes, inbox, accept, clean, start, launch), and left the rest to CI.
- Changed existing tests: `edit.test.ts` and `autonomy.test.ts` take the new warning out before they expect an empty stderr, and the failed-fetch test now covers `strand new`, since the brief changes `new`.

## Assumed or not checked

- assumed: a push that arrives but whose answer is lost leaves the number reserved for the folder that is then created. It follows from keeping the last pick; no test cuts the connection.
- inferred: a slug can't hold dots, slashes or colons, so an IP address or a Tailscale name written with hyphens (`203-0-113-7`) passes the slug check. Matching it would refuse version numbers.
- not checked: a real GitHub origin; all runs used a local bare repository.
