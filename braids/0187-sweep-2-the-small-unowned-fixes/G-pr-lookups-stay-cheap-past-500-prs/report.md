# Report: PR lookups stay cheap past 500 PRs

## What changed and why

- **fdx1.** The lookup of a merged PR by head branch (0187/A) ran in every `braid list` and `view`, once per started item without a PR. It now runs only when the PR list came back full (500 rows), since only then can a PR have left it.
- **The bound in a full list.** A miss is asked again after 10 minutes, the same interval as before, now also kept between CLI runs in `.braid/head-lookups.json`. So it is at most one `gh` call per started item per 10 minutes, however many commands run. A bound by the item's age wasn't used: an item started long ago is the one whose PR can have left the list. The file is read and written only by reads that accept the 30 s GitHub cache (`list`, `view`, `status`); `--fresh` asks again, and `accept`, `launch` and `edit` never read it. `status` shares its read with the commands that act, so it marks only its own head-branch lookup as one that may use the file; how fresh its PR list is hasn't changed.
- **7o9v.** `braid list` and `view` (`readPrStates`) add the open PRs to a full list, without check rollups. That is one more `gh pr list` (cached for 30 s), only in a full list.
- **hfh2.** A test for the top-up in the board's `readGithubAsync`.

0187/A's `head-branch-lookup` fixtures now return a full list, because the lookup runs only then (test file only, `fullList`). Their assertions are unchanged.

## Docs

- Updated: `docs/board.md` (GitHub read), `docs/cli.md` (the `list`, `view` and `status` rows), `docs/development.md` (the files kept between runs).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help text, `docs/decisions.md` (D0167.1 stays true; no decision of the user's), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- A PR list of exactly 500 counts as full, which costs at most the extra reads.
- The running board lists only open PRs after its first read, so a PR opened and merged between two refreshes isn't in its memory. With a list that isn't full, the head-branch lookup no longer finds it for a started item; `braid accept`'s recorded link and the next board start still do. This gap is older than 0187/A, which covered it only for started items.
- A project without a `.braid/` folder keeps nothing between runs (a read command makes none).

For later items: the running board could list every PR again now and then, so it also sees a PR opened and merged between two refreshes.

Needs the user: none

## Impact

- components: `braid list`, `view`, `status`, `edit`, `coordinate` and the board read PRs through the changed `readPrStates`/`withAcceptedPrs`; `Github` gains the optional `full` and `cacheMs`. In `coordinate.ts` `read()`, which `accept`, `launch`, `drop`, `start`, `next`, `clean` and the PR reference commands share, `cacheMs` is set only for `status` (`clean` passes a cache age of its own and still never reads the file). Callers searched: `src/commands/{braids,coordinate,edit,board}.ts`; other users of `live` (`launch`, `moves`, `queue`, `pauses`, `board/switch.ts`) pass no cache age, so they never read the new file.
- data: a new cache file `.braid/head-lookups.json` in the main checkout; it can be deleted at any time.
- docs: the three files above.

## Verified

- A list that isn't full makes no lookup, a full one asks each started item once, and a miss holds across processes (not under `--fresh` or for a deciding read): `test/head-branch-lookup.test.ts`, tests "braid list and view make no head-branch lookup when the PR list isn't full", "with a full list each started item is asked once, and a later command asks none", "a miss is remembered across CLI runs for ten minutes".
- `readPrStates` keeps an old open PR: `test/github-old-open.test.ts`, "readPrStates finds an open PR older than the 500 newest, without check rollups".
- The async top-up is tested: "readGithubAsync keeps an open PR older than the 500 newest"; with the `withOpen` call taken out of `readGithubAsync`, `node --test test/github-old-open.test.ts` failed that test alone (3 pass, 1 fail).
- The new tests fail on the braid branch's code: with `src/board/{github,accepted-prs}.ts` at d1a1f8a26, the two test files gave 5 pass, 5 fail (the no-lookup, cross-run, `readPrStates` and `readGithubAsync` tests; the last because `full` didn't exist). That run was before the `cacheMs` change.
- Two `status` runs, each a new process, ask once per started item: `test/head-branch-lookup.test.ts`, "braid status remembers a missed lookup for the next run". With `src/commands/coordinate.ts` at 2268b3f5 it fails: the second run asks 2, expected 0.
- Worker gate: `npm run verify -- -Tests` with 20 files, exit 0, 212 tests, 212 pass, 0 fail (test run 1127 s on a loaded machine). Set: accepted-prs, board-async, board, board-cheaper-reads, board-snapshot, cli, coordinate, done, done-merge, done-record, done-accept-t3, github, github-cache, github-old-open, head-branch-lookup, process-budget, read-caches, readiness, startup-modules, title. The picker suggested 136 of 176 because `github.ts` is imported widely; dropped the rest, which only import the types or reach it through fixtures. CI runs the full suite.

## Assumed or not checked

- assumed: the call counts on a real repository with more than 500 PRs; only the fake `gh` was counted.
