# 0132/H report: docs for the braid as a whole

## What changed

- `docs/getting-started.md`: a new section "Tracing what the work costs": turning it on and off, what is stored and not, where the database and baselines live, and how to read it (`braid stats`, `--metrics`, `sql`, baselines and `compare`, the Metrics page, `braid trace mark`).
- `docs/roadmap.md`: a built entry for braid 0132, with what is not built.
- `docs/decisions.md`: D0132.7: the reacting share and the window calibration are stated bounds, `braid trace mark` writes `mark:<label>`, and trace migration numbers are not reserved.

## Why

Strands A to G each documented their own part. The braid as a whole lacked an entry point for a user, a roadmap line, and the decisions made across strands.

## Validation

- Each doc below read against the strands' reports and the braid's log.
- `npm run verify` and the docs gate (see Verified).

## Docs

| Doc | State |
| --- | --- |
| `README.md` | unchanged: the Tracing paragraph already covers calls, threads, events, messages, limits, `braid stats`, baselines and the Metrics page |
| `docs/getting-started.md` | updated |
| `docs/cli.md` | unchanged: `braid trace`, `braid stats` (metrics, baseline, compare, sql) and the tracing tables are as built |
| `docs/board.md` | unchanged: the Metrics section has Overview, By braid, Thread trace and Control |
| `docs/decisions.md` | updated: D0132.1 to D0132.6 existed (opt-in and local, per-user setting and database, calls as the unit, prices and calibration, metrics, baselines); D0132.7 added |
| `docs/roadmap.md` | updated |
| `docs/autonomy.md`, `docs/braids-format.md`, `docs/development.md`, `docs/npm-distribution.md` | unchanged: nothing in them is made untrue |
| CLI help (`src/cli.ts`) | unchanged: the `trace` and `stats` lines already name mark, metrics, baseline, compare and sql |

## Impact

none: documentation only; no code, setting or format changed.

## Verified

- Worker gate: `npm run verify` exits 0; output lines `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1903` and `select-tests: no tests, typecheck or build: only docs changed`, so 0 tests ran (docs only; CI runs the full suite).
- The first run of the docs gate failed with "CR line ending in worktree" on the three docs I had edited (my script wrote CRLF); converted to LF, then it passed.
- Each doc in the Docs table checked: read against the strands' reports and the braid's log.

## Assumed or not checked

- inferred: the help text matches the built commands, from reading `src/cli.ts` lines 66 and 67 against `docs/cli.md`; the commands were not run again.

## Open

none
