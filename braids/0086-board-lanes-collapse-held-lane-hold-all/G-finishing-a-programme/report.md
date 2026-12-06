# 0086/G report: finishing a programme

## What changed

- **Closing is the user's act, recorded as a request.** `braid programme close <slug> [--by user|pm]`, the board's new `close` action (the card's Close button) and an answered PM close question all write the same thing: one request on `braid-requests` for `pm/<slug>` with the key `programme-close`, answered "Close". The answer's `by` and time are the who and when; the PM's branch is never written (`src/braids/close.ts`, `src/commands/programme.ts`). A second close is refused with who and when. An older plan's `state: done` still reads finished.
- **Panel groups.** `section` gains `held` and `finished`: Needs you, Working, Held / paused and Finished, the last three collapsed by default and remembered in the browser. A programme with every counted row done offers "Finished? Close it" with Close and stays in Working until closed (if the PM asked its close question it sits in Needs you). A finished programme stops stalls, nudges, forwards and pushes as `done` did.
- **Row states derived.** A row that names a braid takes its state from the braid's lane (`shownState` in `src/braids/plan.ts`); only `dropped` and `stopped` are hand-kept. The done count and bar use it. `braid check --plan` notes a disagreeing hand-kept state and passes.
- Demo board gains `docs-site` (every row done: Close offered) and `launch-v1` closed by the user (Finished).

## Why

The brief and the parent brief's "Closing a programme" line: finishing is the user's, with a record, no new store; row states shouldn't be hand-kept twice.

## Validation

See Verified. Screenshot of the demo board with all groups open: `run/demo-board-programmes.png` in this folder (Working, Held / paused and Finished opened; frame 7b of the mockups is the comparison).

Docs checked: `docs/board.md` updated (four groups, finishing, derived row states, rail); `docs/braids-format.md` updated (plan rows, `check --plan` note); `docs/cli.md` updated (`braid programme close`); `docs/decisions.md` updated (D0086.8); the CLI help (`src/cli.ts`) updated; `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged (nothing they say changes).

## Impact

- `src/braids/plan.ts` (plan reader): additions only (`shownState`, `planNotes`); `parsePlan` unchanged, so an older plan still reads. `braid check --plan` prints extra `note:` lines on stderr; exit code and stdout unchanged.
- `src/board/programme.ts` (programme card, panel, stall, nudge and forwards): `Section` gains `held` and `finished`; a plan `done` is now `finished` where it was `null` (off the panel). Row `state` is now the derived one; `ProgrammeRow` and `Programme` gain `closable` and `closed`. Users that meant "not done or stopped" (steerer, size valve, holding, pushes, `programmeOfBraid`) now call `livePm`, so they behave as before. A programme closed by the request record also leaves `toProgrammes`' live count (the unnamed PM checker's `only` rule) and `runByProgramme` (forwards through the PM), as `state: done` does; `throughPm` and `runByProgramme` take an optional `closed` list. `braid programme` is now in `BRAID_COMMANDS`, so `run()` dispatches it. A held programme moves from the Working section to `held`; the phone strip keeps listing it with the working ones.
- `src/braids/requests.ts`: adds `recordEnded` (one write, a request born answered); `openRequest` and `endRequest` unchanged.
- The PM's skill (`braid-pm`, plan-format) says row states are hand-kept: see For later items.

## Verified

- Gate (`npm run verify -- -Tests <53 files>`, explicit set, 274 s, rerun after the review round): 696 tests, 696 pass, 0 fail; docs-gate passed. The set: the picker said every test (shared `src/cli.ts`, unclassified `web/src/App.tsx`), so I ran every test file that touches programmes, plans, the board model, demo data, the steerer, the size valve, holding, notify messages or the CLI help, plus the new `test/programme-close.test.ts` (9 tests). I added no file the picker proposed and dropped the rest (CI runs the full suite).
- Close records who and when, refused twice, answered question is the same single request, card action refused with rows not done: `test/programme-close.test.ts`.
- Row table, one per lane and per hand-kept state, `check --plan` note and pass: same file; `programmes.test.ts` updated where done and held now read finished and held.
- A check can fail: the close test failed first on a second close being accepted (the record read only open requests), then passed after the fix (log, Fixed entry).
- Typecheck of server and web: `npm run typecheck` exit 0.
- Screenshot: `run/demo-board-programmes.png`.

## Assumed or not checked

- assumed: the phone strip and rail look right: typechecked and read, not seen on a phone width.
- not checked: `braid check --plan` notes only what the working tree shows (a braid Done, a row without a braid); a disagreement with Working or Held lanes shows on the board only (log, Found).
- not checked: no CI yet.

## For later items:

- 0086/H: the PM's close question must be `braid ask pm/<slug> "<programme> is finished: close it?" --key programme-close --option Close --option "Not yet"`, and the plan-format reference should say row states are read from the braids (only `dropped` and `stopped` are hand-kept). Skills are not edited here.

## Needs the user:

none
