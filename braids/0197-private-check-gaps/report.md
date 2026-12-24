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

No local test, build or type check: the brief rules them out and this checkout has no installed packages. CI on the PR is the only proof.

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

- the change, its docs and tests: this PR's diff. No behaviour was measured locally.

## Assumed or not checked

- assumed: the code type-checks and the old and new tests pass; only CI will tell.
- assumed: the new tests are red without the change; they were not run.
- assumed: a real lock error in `handover` and `accept` still exits 5 (the code catches only `PublicTextError`); no test, since holding the lock means waiting out its time limit.
