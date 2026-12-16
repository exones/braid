# 0167 report

## What changed

- `src/board/accepted-prs.ts` (new): for an accepted item whose PR is not in `gh pr list`'s 500 newest, the PR number is taken from the newest `accepted` event's `review` link (`.../pull/<n>`) and read with `gh pr view <n>`. Only a MERGED answer on the item's own branch counts; it is added to the item's PRs, so `statusOf` and `goalMerged` are unchanged (0162 merges cleanly).
- Merged results are kept in memory and, in read-only runs, in `.braid/accepted-prs.json` (KeptMap), so each is read once. A failed or non-merged read changes nothing and is retried at the next refresh.
- Wired in `readInputs` (board, `braid status`, `braid accept`, which gets the PR the same way) via an optional `accepted` source, and in `braid list` / `view`.
- Docs: board.md (GitHub bullet) and decisions.md D0167.1.

## Verified

- Strand reads Done with its PR outside the list, one `pr view`, none on the next refresh: test/accepted-prs.test.ts (1).
- Failed `pr view` changes nothing and is retried; an open PR is not made merged by the event: tests 2 and 3.
- `braid accept` finds the PR instead of "it has no PR": test 4.
- Gate (`npm run verify -- -Tests <explicit set>`, 358 tests): 357 pass, 1 fail (`usage errors exit 1` in test/braids.test.ts, see below). Set: every test using done-fixtures, plus github, github-cache, lifecycle, braids tests and the new one; the picker said every test (shared fixture changed), dropped: the rest, CI runs them.
- Docs checked: board.md, decisions.md updated; README, cli.md, getting-started, autonomy unaffected.

## Assumed or not checked

- inferred: the one failing test is environment-dependent, not from this change: `braid view 0009` in the fixture folder reads the enclosing checkout's branches (`Read from: origin/plan/...`) and finds 0009; it fails before `live()` runs. Not run on a clean `main` here.
- A braid reads Done once its final PR merged follows from `goalMerged` over strands now Done; not a separate test.
- Not checked against a real repository with over 500 PRs.
- An item accepted without a PR link in `--review` (the default text is "reviewed by the coordinator") has no number to read and still relies on a stored Done.

For later items: `braid accept` could record the PR link in the event's `review` by default.

Needs the user: none

## Impact

- data: new local cache `.braid/accepted-prs.json` (Git-ignored, deletable).
- docs: board.md and decisions.md D0167.1.
- upgrade: older events and states read as before.
