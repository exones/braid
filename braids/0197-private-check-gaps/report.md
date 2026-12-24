# 0197: the private-details check's gaps

## What changed

- `braid strand new` refuses a title, `--slug` or folder name that names a private detail, and `braid edit --title` a title, both as `braid new` does, before anything is written.
- Every `--thread` (and `--child`) value of the commands in `THREAD_FLAGS` is checked in `src/cli.ts`, before the command runs. A T3 thread id (a uuid with T3's own words around it) always passes.
- `/home/<word>`, `/media/<word>` and `/private/<word>` with no further `/` or `\` on their line (a later route or URL after a space aside) pass. They stay refused when the word is this machine's user or host name, after `file://`, for `/private/var`, `tmp` and `etc`, and when the path is one of this machine's known folders.
- A shortened IPv6 address needs a digit: `db::add` and `a::b` pass, `fe80::1` doesn't.
- A home path split by a line break directly before or after `home` or `Users` is joined before the check, so it is refused.
- `braid handover` and `braid accept` exit with 1 on the private-details refusal, as the other commands do. A real lock error still exits 5.

## Why

0093 left these gaps: a strand's title became a public branch name unchecked, and ordinary routes and code were refused.

## Validation

No local test, build or type check: the brief rules them out and this checkout has no installed packages. CI's full suite, green on Windows and Ubuntu at 16aa56c0, is the proof that the tests pass; that they are red without the change was read from `main`'s code, not run.

## Docs

- Updated: `docs/braids-format.md` (Public text), `docs/cli.md` (`strand new`, `edit`), the help text of both commands.
- Checked, still true: `docs/board.md`, `docs/decisions.md` (D0093.2), `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (searched for the check's words).

## Open

- A bare folder name with a space and nothing after it (`/home/John Smith`) can't be told from prose, so it passes.
- A route with a later slash in the same line (`/home/dashboard and/or ...`) is still refused, as on `main`.

For later items:

- `braid import` makes braids from old files, and their titles are not checked by this change.

Needs the user: none

## Impact

- components: `braid` CLI (`strand new`, `edit --title`, every `--thread`, the exit code of the refusal in `handover` and `accept`). `privateIn` is also used by the board's copy of T3 questions and card titles (`src/board/t3-requests.ts`), which now keeps bare routes and `a::b` text.
- data: nothing already written is checked again; no format change.
- docs: `docs/braids-format.md`, `docs/cli.md`, help text.

## Verified

- the code type-checks and the old and new tests pass on Windows and Ubuntu at 16aa56c0 (`npm run verify:full`): https://github.com/exones/braid/actions/runs/51470547708
- the 0093 tests are unchanged: `git diff origin/main...16aa56c0 --numstat` gives `130 0 test/private-text.test.ts`, so the diff only adds.

### Red without the change (read, not run)

Each new test in `test/private-text.test.ts`, against `main`'s code (`git show origin/main:<file>`). Nobody ran them there; a test stops at its first failing assertion, so the parts below are read one by one.

- "a bare /home, /media or /private folder ...": fails on `main`. `privateIn` (`src/braids/private-text.ts`) takes every match of `pathsIn` as a path, so `/home/dashboard`, `/media/uploads/`, `/private/members` and `/home/robinvales` are reported where the test expects nothing. Pass on `main` too (guards): the paths with a further folder, `/private/var|tmp|etc`, the machine's names, `file://` and `host:`.
- "a folder name the path reading stops in ...": fails on `main` only through the routes in prose, which `main` reports as paths. All nine refusals pass on `main` too (guards for what `route()` must not let pass).
- "a shortened IPv6 address needs a digit": fails on `main` on `db::add, a::b`, which `IPV6` matches and nothing filters out. Pass on `main` too: `fe80::1`, `2001:db8::a`, `a::b1`.
- "a home path split by a line break ...": fails on `main`. `privateIn` joins no lines, and `pathsIn`'s POSIX pattern (`src/braids/cleanup-request.ts`) needs `/home/` followed by a character that is no space, so the three POSIX splits give nothing. The two `C:\` splits are refused on `main` too, by the drive alone; only the named words differ (`C:\Users\` and `C:\`). `for all Users ...` passes on `main` too.
- "strand new and edit --title refuse ...": fails on `main`. `newStrand` and `editItem` (`src/commands/edit.ts`) call no check, so nothing is thrown. The clean titles pass on `main` too.
- "a --thread or --child that names a private detail ...": fails on `main`, where `checkThreadText` doesn't exist. That alone makes the T3 ids that must pass fail there.
- "every command that stores a --thread ...": fails on `main` for each of the twelve commands, whose expected words `would be published on a public record branch` are nowhere in `main`'s `src/`, and which `src/cli.ts` checks only against T3 (`checkThread`). For `handover --context` and `accept --review`, `main` refuses but exits 5: its `catch` for these commands takes `UsageError` and `GitError`, not the refusal. That no record branch moves and nothing is written holds on `main` for those two as well.

## Assumed or not checked

- assumed: a real lock error in `handover` and `accept` still exits 5 (the code catches only `PublicTextError`); no test, since holding the lock means waiting out its time limit.
