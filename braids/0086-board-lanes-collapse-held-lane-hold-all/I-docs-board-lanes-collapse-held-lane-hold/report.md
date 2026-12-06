# 0086/I report: docs as a whole

## What changed
- Wording: "over a threshold" now reads as a window down to its threshold (the share left) in README.md, docs/autonomy.md, docs/board.md, docs/roadmap.md, D108, the board's start line (`src/commands/board.ts`, its test) and the code comments 0086/B and the J review listed (`demo.ts`, `steerer.ts`, `limits.ts`, `pauses.ts`).
- docs/board.md: the Codes paragraph says the push's Thread button opens the PM's thread (a push has no click link).
- docs/decisions.md: D86, D88, D109 and D59 rewritten for 0086 (Held lane, Finished group, share left; former wording in docs/decisions-history.md); D70, D92 and D93 now say a Long turn also pushes (D0086.3); their former wording stays in docs/decisions-history.md. New D0086.10 (the Held lane, collapse) and D0086.11 (limits as the share left); D32 points to D0086.10.
- docs/roadmap.md: a braid 0086 entry. README.md: the board bullet names the Held lane, the Long turn mark and T3 approvals as requests; alt text of both images updated. docs/braids-format.md: the lane lists have Held.
- Screenshots retaken on `braid board --demo` (port 7911, `HOME` and `USERPROFILE` in a scratch folder, never 7800 or the real `~/.braid`): `docs/images/board.png` (1440x1000 at 2x; Needs You shows only the first two cards and the Long turn card, the rest hidden in the page for the shot), `docs/images/board-phone.png` (390x844 at 2x), `docs/design/board-screenshots/110`, `111`, `112` and `91-paused-board.png`.
- Merged: origin/braid/0086/H-skills-holds-that-hold-finishing-a (PR #513 had not merged) into this branch; origin/main was already in it.

## Docs checked
- README.md: updated. docs/getting-started.md: unchanged (0086/H's text on holds, close and limits is in; read as a whole, no repeats found). docs/cli.md: unchanged (0086/H and the strands cover it). docs/board.md: updated. docs/autonomy.md: updated.
- CLI help text (src/cli.ts and usage lines): unchanged except the board start line in `src/commands/board.ts`.
- docs/development.md: unchanged. docs/decisions.md: updated. docs/braids-format.md: updated. docs/roadmap.md: updated. docs/npm-distribution.md: unchanged.

## Verified
- gate: `npm run verify` (the picker suggested the whole suite, since the diff touches shared files, and the quick gate ran it, 27 min): exit 0, 1364 tests, 1363 pass, 0 fail, 1 skipped.
- docs gate after the review fix: `pwsh scripts/Test-DocsGate.ps1` passed (text=1972).
- stale wording: `rg -n -i "over (its|a|the) threshold"` and `rg -n "opens the PM thread"` over README.md and docs/ find only docs/decisions-history.md.
- screenshots: taken from `node dist/cli.js board --demo --no-open --port 7911` in headless Edge, each looked at before it was kept.

## Impact

Only the board's start line text changed in code (`limitsLine`, its test updated); users outside this item: none.

## Assumed or not checked
- assumed: board.md's earlier lines 84 and 90 (J review) were already fixed by 0086/J; `rg "opens the PM thread"` finds none in README.md or docs/ outside history and design mockups.
- not checked: every sentence of the long docs was read; the merged text of 0086/L was spot-checked by search for repeats of the key terms, not read line by line.
