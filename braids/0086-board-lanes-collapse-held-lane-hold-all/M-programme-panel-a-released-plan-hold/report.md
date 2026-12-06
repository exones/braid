# 0086/M report

## What changed

`toProgrammes` (`src/board/programme.ts`) no longer reads `plan.hold` and `plan.state === "held"` directly. It decides the plan's own hold with `planHoldReads(slug, plan, sig.released)`, the reader the CLI, the wake and holding already use. After Go (`markReleased`) a programme held only by its plan file leaves Held/Paused and shows no hold line; while the plan hold still reads, it shows held with its hold line. The same reading now drives the hold text, the "Paused" wording and the card's Resume now. One new test in `test/programmes.test.ts`.

## Why

Final review of 0086 (PR #515): after Go, a programme held only by its plan stayed in Held/Paused with no Go button, because the panel ignored the release stamp.

## Docs

Checked README.md, docs/board.md, docs/cli.md: none are made untrue (they already describe Go as releasing a plan hold). None updated.

## Open

For later items: none. Needs the user: none. Gate picker suggested 93 of 122 test files; ran that suggestion unchanged (nothing added or dropped).

## Impact

`toProgrammes` is used by the board's programmes panel and cards (and `src/board/model.ts` callers). A plan hold newer than the last Go, or a plan with no Go yet, reads as before. Only a plan hold released by Go changes: it no longer counts. Pinned by the new test.

## Verified

- New test "a programme held only by its plan leaves Held after Go, and shows held before it (0086/M)": on the old source (PR #515 head code) `node --test test/programmes.test.ts` gave pass 16, fail 1 (this test); with the fix pass 17, fail 0.
- Worker gate `npm run verify` (exit 0): tests 1368, pass 1367, fail 0, skipped 1.

## Assumed or not checked

none
