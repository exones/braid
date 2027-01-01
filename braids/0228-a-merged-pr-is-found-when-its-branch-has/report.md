# 0228: a merged PR is found when its branch has another name

## What changed

- `src/board/accepted-prs.ts`: when the recorded branch answers "no merged PR", GitHub is asked once more by the start of the branch name (`head:braid/<number>/<letter>-` or `head:braid/<number>-`), in the single, batched and board reads. Only a PR with the item's id, merged since the item was last started, counts. A miss is kept only after both questions were answered; a kept PR of another branch of the item now stands.
- `src/commands/clean.ts`: a merged PR's head proves something about an item's branch only when the PR came from that branch.
- Docs: `docs/decisions.md` (D0228.1), `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`. Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, CLI help.

## Why

Past GitHub's 500 newest PRs, a strand whose PR merged from another slug read Working for good, and its braid could not close.

## Decisions

- The second question applies the last-start rule itself: another slug is likely an earlier attempt.
- A batched read asks the second questions only for the items its first round reached, so a print-only read makes at most 4 more queries.

## Verified

- Type check (`braid gate`): exit 0.
- Lookup, counter-cases (another item's branch, older merge, failed first read), batched and board reads, and `clean` keeping branch and worktree: `npm run test -- test/head-branch-lookup.test.ts`, 16 tests, 16 pass.
- Kept answers and the extra call after a miss: `test/kept-merged-prs.test.ts`, 14 of 14; lookup limits: `test/lookup-bound.test.ts`, 74 of 74.
- GitHub answers the search as a prefix, both by `gh pr list --search` and by a GraphQL `search` with `repo:{owner}/{repo}` filled by `gh`: read-only calls on this repository (`head:braid/0097/L-` gave only PR #725; `head:braid/0021-` only the story's #122).

## Assumed or not checked

- assumed: the new tests fail on the old code, since it asks only by the recorded branch and gave `clean` every merged PR's head; not run against it.
- inferred: the full suites pass on Windows and Ubuntu; CI runs them.

For later items: none

Needs the user: none

## Impact

- components: the `braid` CLI and board: one more `gh` call (or query) after an answered miss in a full-list project; `braid clean` keeps an item's branch whose merged PR came from another branch.
- data: `.braid/head-lookups.json` can hold a PR of another branch of the item; an older braid asks such an entry again.
- docs: `docs/decisions.md`, `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`.
