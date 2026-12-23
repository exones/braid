# 0190/F: braid check and launch, clearer refusals and warnings

All 7 entries are fixed. The new `braid check` findings are warnings, so existing briefs still pass.

| Entry | What changed | Commit |
| --- | --- | --- |
| 2026-11-24-zfcm(1) | `braid check` warns on unticked boxes beside a written `report.md` (from braid 0091, unfinished items; accept's own `openBoxes`) | b8a63c408 |
| 2026-12-04-m0fi(2) | Warnings for an unknown dependency and for dependencies that go in a circle | b8a63c408 |
| 2026-12-06-97hb(1) | `lacks ## Impact` names a heading that differs only in level or case; the check is as strict as before | b8a63c408 |
| 2026-12-06-97hb(2) | A `kind:goal` braid with no strands yet no longer has its own report checked as a story's | b8a63c408 |
| 2026-12-04-luud(1) | An unknown role is named, with the four roles, before the usage line | fdc011ce6 |
| 2026-12-22-xzc8 | A braid marked Working with no start on the record is refused as never launched, naming `braid unqueue <n>` (message only, D0171.3) | 6396849af |
| 2026-12-23-0cxt | `launch` checks `--thread` as well as `--child`; both warnings are printed | 8bc8bf5d2 |

Docs: updated `docs/cli.md` (thread ids, `braid check`), `docs/braids-format.md` (`braid check`, the goal and Impact rules) and the `check` help line in `src/cli.ts`. `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md` and `docs/npm-distribution.md`: unaffected.

On this repository `braid check` now warns about three old items with unticked boxes beside a report (0107, 0114, 0118); no unknown or circular dependency.

Decisions:
- `check.ts` imports `openBoxes` from `src/commands/done.ts` instead of moving it: 0190/E writes `done.ts`.
- The box warning skips Done and Dropped items (stored status, and the record in `braid check`), since nothing is left to tick there.

For later items:
- Move `openBoxes` (and `hasBoxSection`) from `src/commands/done.ts` to `src/braids/evidence.ts`, so `braids/` doesn't import a command.

Needs the user: none

## Impact

- components: `braid check` (also CI and every project) prints new warnings, never new errors; `braid launch` refusal texts and its thread check. `checkBraids` has other callers (`readiness.ts`, `backlog/import.ts`, `cli.ts`; found with `rg checkBraids src`): they read `errors`, and only `braid check` prints warnings.
- components: `impactProblem` has one caller, `check.ts` (`rg impactProblem src`); `checkThread` is called only by `cli.ts` (`rg checkThread src`); `lineRefusal` only by `launch.ts` (`rg lineRefusal src`).
- data: a goal without strands drops one error; nothing is written.
- docs: `docs/cli.md`, `docs/braids-format.md`, the `check` help line.

## Verified

- The 8 new or changed tests fail on the old sources: with `src` at 7fbd9bfd, `braid gate -- node --test test/evidence.test.ts test/launch.test.ts test/thread-check.test.ts` gave 57 tests, 49 pass, 8 fail (zfcm; 97hb goal; 97hb heading; m0fi; 0171 line refusal, which now covers xzc8; bad arguments and role `fix`, luud; 0cxt).
- Quick gate, `braid gate -- npm run verify -- -Tests <24 files>`: 291 tests, 290 pass, 1 fail: the file `test/programme-switch.test.ts` ran into its per-file time limit (1522 s) on a busy machine, with no failing test inside it.
- That file passes on the same sources: `braid gate -- node --test test/evidence.test.ts test/programme-switch.test.ts` gave 52 tests, 52 pass (17 and 35).
- `braid check` on this repository: 181 braids, 352 strands, no errors.

## Assumed or not checked

- assumed: the suite on Linux; CI runs it.
- assumed: the time limit in the quick gate is machine load: two later runs of the file alone were also cut off by the limit while still passing test by test.
- The picker suggested every test (`src/cli.ts` is a shared part). Run instead: autonomy, board-unreadable, braids, check-changed, cli, done, done-record, evidence, import, launch, line, plan-queue, process-budget, programme-autonomy, programme-switch, queue, queue-take-wake, quiet-warnings, readiness, startup-modules, stored-statuses, strand-letters, thread-check, unreadable-other-items. The rest (board pages, trace, others) is left to CI.
