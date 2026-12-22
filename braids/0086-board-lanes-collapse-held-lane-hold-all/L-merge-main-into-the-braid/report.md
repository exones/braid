`origin/main` (b59feb19) is merged into this strand branch by a merge commit, with every conflict resolved keeping both sides. 21 files conflicted. Nothing new behaves differently: 0086's lanes, Held lane, Hold and Go, Hold all, long turns and `% left` limits stay, and main's 0080 stop, 0132 metrics and Metrics page, the size valve, the notice gate and the other ~40 merged PRs stay.

Conflicted files and how each was resolved:

- `src/braids/limits.ts`: both. `Limits` has main's `resumeGap` and the valve keys plus 0086's `sessionLeft`, `weeklyLeft`, `oldForm`; `session`/`weekly` read `N% left` (or the old percent used), the other keys read as main's table says.
- `src/board/t3.ts`: both. The snapshot returns main's `sizes` and 0086's `turns`; main's role typing kept, with `turnOf`.
- `src/board/model.ts`: both. `BraidCard` has 0086's `long` (LongTurn[]) and `holdFile`, and main's valve mark as `valve`; `BoardData` has `holdAll` and `warnings`; asks sort newest first (main, D0128.1) and carry 0086's marks.
- `src/board/programme.ts`: both. The programme has 0086's `long` and hold fields, and main's valve mark as `valve`; requests newest first.
- `src/board/steerer.ts`: both (imports only). 0086's hold imports and `deliver`, main's `DEFAULT_LIMITS` and `recordEventRow`; main's staggered resume merged by git.
- `src/board/resume.ts`: both. Sends go through 0086/E's `deliver`; main's "queued" answer from the notice gate is kept (see Decisions).
- `src/board/deliver.ts`: not conflicted, changed: `deliver` returns `{ ok: true, queued: true }` for a send the notice gate holds, without a retry.
- `src/cli.ts`: both. `pause --all`, `--programme`, `resume --all-holds` imports and help next to `usage`, `trace`, `stats`, `check --changed`; `check` help says all of it.
- `src/commands/board.ts`: both (`hold`, `go`, `hold all` actions next to main's `warnings` and answers).
- `src/commands/pauses.ts`: both. `resume` with nothing to clear marks "no change" for main's trace and keeps 0086's plan-hold message.
- `web/src/App.tsx`: both. The Holding box and "Go sent" line, and the valve mark (`LongThread`, now fed from `valve`).
- `test/board-nudge.test.ts`, `test/board-steer.test.ts`, `test/limits.test.ts`, `test/t3.test.ts`: both sides' tests kept; `board()` in the steer test takes `plans` and `gate`; `limits` expectations use `DEFAULT_LIMITS`; the reasons set has `long turn` and `action`.
- Docs, both sides' text kept (0086/I rewrites them as a whole): `README.md`, `docs/board.md` (Hold and Go, Hold all, then Long threads), `docs/cli.md`, `docs/decisions.md`, `docs/decisions-history.md`, `docs/getting-started.md`. `docs/braids-format.md`: main's one-line pointer to the braid-pm plan format replaces the field list (0086's `hold:` fallback wording is in that skill's file).

Leftover 2026-11-30-wemj (0080/E's interrupt on 0086/E's seam): already true for Hold. `stopAll` (`src/board/steerer.ts`) stops the working top-level threads with `stop: true` before the hold text (hold step) and before a limit pause's text; Hold all uses the same step. A resume or Go sends no interrupt (the threads are idle then); say if wemj meant that too.

Decisions: a name clash on the board data, `long` (0086/J's long turns) and main's size-valve mark; the valve mark is renamed `valve`; a resolution that was only a naming choice, no behaviour.
For later items: 0086/I rewrites the docs as a whole (both sides' text is in them now, so a rewrite may find repeats). Main's `braid-pm` plan-format file holds the plan fields now; check its `hold:` line says what 0086/C says.
Needs the user: none

## Impact

- `deliver` (src/board/deliver.ts): used by the hold, Go and resume sends; a send the notice gate holds now counts as sent-and-waiting, not failed; the other results are unchanged.
- The valve mark field `long` → `valve` on `BraidCard` and `Programme`: used by `src/board/valve.ts`, the board page and `test/board-valve.test.ts`, all updated; no other reader.
- `Limits` gained main's fields next to 0086's: every reader of `readLimits` sees both.

## Verified

- Merge: `git merge-base --is-ancestor origin/main HEAD` and `rg '^(<<<<<<<|>>>>>>>)'` (finds none) at this PR's head; `git show --remerge-diff <merge>` shows the resolutions.
- Build and typecheck: `npm run build` exit 0 after the merge.
- Gate: `npm run verify`, run twice. First run: 1343 tests, 1340 pass, 2 fail (`git-pin` and the `thread send` seam list, both from the merge; fixed). Second run, 12 min: exit 0, `ℹ tests 1343`, `ℹ pass 1342`, `ℹ fail 0`, `ℹ skipped 1`. It includes 0086's `board-hold-go`, `board-hold-all`, `holds`, `long-turn`, `board-nudge`, `board-steer`, `limits` tests and main's `board-valve`, `board-t3-mcp`, `board-cheaper-reads`, `t3`, `trace`/`stats` tests.
- The two fixed failures: `node --test test/git-pin.test.ts test/board-hold-go.test.ts test/board-hold-all.test.ts test/holds.test.ts test/long-turn.test.ts` → 77 tests, 77 pass.

## Assumed or not checked

- assumed: the word-level merge of the long doc paragraphs (README, `docs/board.md`, `docs/cli.md`, `docs/getting-started.md`) reads right; I checked the limits, reminder and Long threads paragraphs, not every sentence.
- not checked: the board page in a browser (`web/src/App.tsx` merged, typechecked and built, not looked at).
