# 0187/A: Done, PR and CI reads come out right

## What changed

All nine leftovers triage.md assigns to 0187/A are fixed. Each has its own commit and a test that fails on the old code.

- **8hr9** (open strand PR read as "no PR"): `gh pr list --state all --limit 500` drops an open PR older than the 500 newest, and the join only walked that list. The open list's extra PRs are now added, in the sync and the async read. Confirmed from the code and a faked 500-PR list, not against the other project's real PR numbers.
- **y0sm** (Done lost when a merged PR leaves the 500 newest): an item whose last move is `started`, with no `done`, no accepted PR number and no PR in the list, is looked up with `gh pr list --head <started branch> --state merged`. A hit is kept for the process, a miss isn't asked again for 10 minutes. `braid edit --status Done` and the board's reads use the same lookup. The 14-day limit of the bulk writer is unchanged, so the board reads such an old item Done from its PR but writes the `done` event only through `edit --status Done`.
- **mipi** (relaunched item read as accepted): a stored Done with an open PR and a `started` event is Working with no accepted head, unless an `accepted` event matches the head. Without any `started` event the old stamp reading stays.
- **l9nz**: `braid strand new` warns when the record reads the braid Done and names `braid edit <braid> --status Planned`.
- **jzu6**: `check --plan` gives the "record it with braid drop" advice only when the braid's not-Done state is known (not offline).
- **to3q**: ran `braid edit 0084/F --status Done`; the record now has `done` (PR 388) and `braid check` no longer warns.
- **6qg2**: a green `braid ci` answer on a branch with an open PR adds a `note:` naming the PR and `braid pr wait <n> --head <sha>`, unless the answering commit is the PR's head. D71 is unchanged.
- **kncv**: the wait for a newer run after a cancel ends 5 minutes after the cancelled run's own end time (`completed_at`), at most 5 minutes after the call's start, so a short call long after a cancel answers 1 instead of 3 forever. "No run at all" still counts from the call, never from a commit's time (a commit's time isn't its push time; review of 7974791).
- **fzoz**: part (1): a finished run with a zero `startedAt` counts as the oldest, a queued or running one still as the newest. Part (2): the grace test now asserts the wait answers at once for a check started 10 minutes ago and waits at least 90 s for one started 30 s ago. Part (3) is dropped, as triage says.

## Docs

docs/cli.md updated (`braid ci` start limit and open-PR note, `strand new` warning). README, board.md, autonomy.md, getting-started.md, decisions.md, braids-format.md, roadmap.md, development.md and npm-distribution.md: unchanged, nothing there states these behaviours.

## Verified

- Each fix fails before and passes after: `test/github-old-open.test.ts` (8hr9), `test/head-branch-lookup.test.ts` (y0sm, 3 cases, 3 red on old code), `test/lifecycle.test.ts` (mipi, 6 pass 1 fail on old code), the l9nz and jzu6 cases in `test/done-record.test.ts`, `test/wait.test.ts` (kncv: 2 tests, both red on 7974791; 6qg2), `test/pr-wait.test.ts` (fzoz, 22 pass 1 fail on old code).
- The gate: `npm run verify -- -Tests <22 files>` exit 0: docs-gate passed, typecheck passed, 229 tests, 229 pass, 0 fail (about 17 minutes).
- to3q: `git show origin/braid-requests:lifecycle/0084-F.json` holds `started` and `done` (pr 388); `braid check` prints no 0084/F line.
- Test picker: it suggested every test because `test/support/done-fixtures.ts` is shared. I ran an explicit set instead: github, accepted-prs, lifecycle, done, wait, pr-wait and board tests reaching them, plus cli, programme-close and the request-wait tests. The fixture change only adds a `--head` branch to its fake `gh pr list`.

## Assumed or not checked

- 8hr9: the cause is inferred from the code and the fake list; the other project's real run wasn't read.
- y0sm: not run against GitHub; the real `gh pr list --head … --state merged` answer shape is assumed from the fields the existing `gh pr view` read uses.
- 6qg2: a live conflicting PR wasn't run; the fake covers the open-PR note.
- Full suite: left to CI.

## Impact

- components: the board's PR read (`readGithub`, `readGithubAsync`, `withAcceptedPrs*`) makes one extra `gh pr list --state open` call when the list has 500 entries, and a head-branch lookup per started item with no PR, at most one per item per 10 minutes.
- data: `0084/F` got a `done` event on braid-requests (to3q).
- docs: docs/cli.md.
- client communication: `braid ci` output gets a `note:` line after `green`, `braid strand new` a `warning:` line on stdout.

## For later items

- `readPrStates` (used by `braid list`/`view`) still reads only `--state all --limit 500` with no open top-up; its open PRs older than 500 are not added.

## Needs the user

none
