# 0142 report

A programme held only by its plan (`hold:` / `state: held`, no record tagged with it) now has a non-null `held` in `/api/board`, so its card shows the held line and Go. Go calls the existing programme Go (`goAction` / `planHeld`), unchanged.

## Changed
- `src/board/programme.ts`: `held` falls back to the plan's hold when `planHeld`, no record is tagged and the programme isn't over: who `the PM of <slug>`, since the plan's hold time (now when the plan has none), the plan's words, its open braids.
- `web/src/App.tsx`: the Go dialog reads "the programme" when no braid is listed.
- `test/programmes.test.ts`: the 0086/M test now asserts `held` before Go (failed on the old code: `held` was null) and null after Go.
- `docs/board.md`: Go bullet says a plan-only hold shows its Go.

## Verified
- New assertion fails before the fix: `node --test test/programmes.test.ts` on the old `src/` fails with "0142: its card has a hold, so it shows Go".
- Tagged and unheld programmes unchanged: `node --test test/programmes.test.ts test/board-hold-go.test.ts test/holds.test.ts`: 52 pass, 0 fail (plan-only Go release is covered in board-hold-go.test.ts).
- Gate `npm run verify`: exit 0, 1368 tests, 1367 pass, 0 fail, 1 skipped (~21 min).
- Docs checked: docs/board.md (updated); README, getting-started, cli, autonomy and the internal docs don't describe this case.

## Assumed or not checked
- No screenshot of the card before and after Go: assumed from the unchanged `ProgrammeHoldGo` which renders Go whenever `held !== null`; no live board run.
- Quick gate picker suggestion not listed separately; the gate ran its own set.

## Impact
- `ProgrammeHold` consumers (`ProgrammeHoldGo`, card line, `programmeSent`): users outside the item see a non-null `held` for plan-only holds, which is the intent; tagged-record and unheld programmes are unchanged. none otherwise.
