# 0104/D report: item times

## What changed

- **`braid times [<id>] [--since <YYYY-MM-DD>]`** (`src/commands/times.ts`, new, from #438's; wired in `src/cli.ts`): one line per item with the launch (the `started` event), the PR opened (+ span from the launch), the first handover (the item's earliest review request, + span) and the merge (+ span from the launch, and PR to merge). A braid number shows the braid, its strands indented and a total (first start to last merge; `so far` while some are open); a strand id shows one item; no id shows every item. A time with no record is named (`launched: no record`, `PR: none found`, `handover: no record`, `merged: not yet | no PR`); an item never launched through braid takes its spans from the PR's opening.
- `docs/cli.md`: the command's row. `src/cli.ts`: its help line.
- `test/times.test.ts`: 5 tests (full item, never launched, open PR and no PR, braid with strands and total, `--since` and bad arguments), with the lifecycle, requests and `gh` faked; it imports `./support/git-pin.ts`.

## Why

So the fast lane can be compared with the full process from records that already exist. Name kept: `braid times` (a flag on `braid status` would have mixed a read-only history into a live view).

## Validation

Docs checked: `docs/cli.md` updated; `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged (no record or behaviour of theirs changes; nothing the user decided).

Test picker: suggested every test (`src/cli.ts` is shared). Per BRAID.md I ran an explicit set: `times` (new), `cli` (help text and dispatch checks), `decisions` (the same command shape), `braids` (`normaliseId`). Dropped: everything else, which `times.ts` and one dispatch line don't reach.

## Verified

- Gate: `npm run verify -- -Tests test/times.test.ts,test/cli.test.ts,test/decisions.test.ts,test/braids.test.ts`: exit 0, 32 tests, 0 failing, about 62 s (typecheck included).
- The tests fail on a wrong span: with the PR-to-merge span changed in the built `dist/commands/times.js`, 2 of 5 fail; restored, 5 pass.
- Output on this repository (`node dist/cli.js times 0079`, `times 0104`, `times` on the 2026-12-04 records):
  ```
  0079    launched 2026-11-25 21:08 UTC · PR #330 opened +1h19m · handover +1h41m · merged +3h16m (PR to merge 1h58m)
  total   1 of 1 merged · first start 2026-11-25 21:08 UTC · last merge 2026-11-26 00:25 UTC · 3h16m
  0104/A  launched 2026-12-02 09:03 UTC · PR #440 opened +21h26m · handover: no record · merged +22h14m (PR to merge 47m)
  0104/B  launched 2026-12-03 07:19 UTC · PR #441 opened +13m · handover: no record · merged +1h07m (PR to merge 55m)
  0104/C  launched 2026-12-04 14:18 UTC · PR #471 opened +23m · handover: no record · merged +1h02m (PR to merge 39m)
  0128    launched 2026-12-04 14:43 UTC · PR #472 opened +1m · handover: no record · merged +31m (PR to merge 30m)
  ```
  Over the whole repository: 325 items, 201 with no launch record (older than the lifecycle record or started by hand), 300 with no handover record (a handover is a request, and the record keeps only what was written).

## What the records lack

- The go before the launch (the PM's or coordinator's decision), so a fast-lane item's fix-coordinator start isn't shown: the `started` event is the worker's.
- Review time and rounds, CI time: no record of them; a PR's own times are all GitHub gives from `gh pr list`.
- The handover only where a review request was opened; a handover that was answered in chat leaves no trace.
- A launch before the lifecycle record exists (201 of 325 items); the first PR of an item reopened under a new number counts only as the newest merged PR.
- Inferred: a restart of the same item (a second `started` event) shows only its first one.

## Assumed or not checked

- inferred: the merged PR chosen for an item with several (newest merged, else newest opened) is the one that landed; not checked against every old item.
- Windows only; `gh` and git behaviour on Ubuntu is the CI's to show.

## Impact

none: a new read-only command; shared pieces (`loadLifecycle`, `loadRecord`, `keyOfBranch`) are only read.

For later items: none.
Needs the user: none.
