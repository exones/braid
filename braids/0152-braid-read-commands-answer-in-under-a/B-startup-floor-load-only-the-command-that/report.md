# 0152/B Startup floor: load only the command that runs

`braid --version` took 0.3 to 0.5 s because `src/cli.ts` imported all 47 command modules (and through them the board, T3, trace and GitHub code, 165 files in all) before it looked at the command. Now each command's module is loaded by a dynamic `import()` when that command runs.

What changed:

- `src/cli.ts`: no command module is imported at the top; `dispatch` and `dispatchMain` import the module of the command that runs. The error classes the catch blocks test (`GitError`, `LockError`, `FormatError`, `ImportRefusal`, `ProjectsFileError`, `ThreadRefusal`) load only when something is caught. `run()` is async because of it (`test/cli.test.ts` awaits it). The thread check loads the T3 client only when `--thread` or `--child` is given; the trace event wrapper loads the trace record only for a command that writes an event.
- Four small modules so common imports stay light: `src/commands/usage-error.ts` (`UsageError`, `normaliseId`; `braids.ts` re-exports them and about 35 modules now import them from here), `src/commands/args.ts` (`parse`, `str`; `edit.ts` re-exports them), `src/commands/thread-flags.ts` (the options that name a thread), `src/trace/event-kind.ts` (`eventKindOf`; `events.ts` re-exports it). `decisions.ts` takes `gitSync` from `gitio.ts` instead of `done.ts`.
- Modules loaded: `--version` and `help` 165 to 6, `limits` 14, `decisions` 23, `check` 18.
- `scripts/braid-commands.mjs` / `scripts/compare-braid-output.mjs`: `EDGE_COMMANDS`, the failing and refusing commands (unknown command, no arguments, `--help`, a missing or malformed id, a wrong option, `board --help`, `pr`), run by the output check with the read commands.
- `run/floor.mjs` (this item's folder): the interleaved A, A2, B and bare `node -e ""` timer used below.
- Node's compile cache was tried and is left out: no gain beyond the noise (below).

## Result

Median ms (min-max), every run a fresh process, variants interleaved in a seeded random order per round, in this repository. A is the base build (`29fd24be`), A2 the same build again (the A/A run), B this strand's build, bare is `node -e ""` from the same rounds. Raw runs, order and CPU per round are in `run/floor-1.json` and `run/floor-2.json`. Windows 11, node 26.13.0, git 2.55.0.

Run 1 (15 runs, CPU 35-65% from other programs):

| Command | bare | A | A2 | B | A/A spread | B/A |
|---|---|---|---|---|---|---|
| `--version` | 74 (46-211) | 356 (262-693) | 311 (254-620) | 73 (57-144) | 14.5% | 0.22 |
| `help` | 75 (55-285) | 351 (271-692) | 334 (265-975) | 89 (62-226) | 5% | 0.26 |
| `limits` | 93 (51-222) | 359 (260-946) | 353 (269-1037) | 118 (80-283) | 1.8% | 0.33 |
| `decisions 0150` | 87 (47-232) | 1262 (930-3169) | 1430 (920-2662) | 1120 (720-2408) | 13.3% | 0.83 |
| `autonomy 0150` | 89 (47-216) | 1746 (1317-2910) | 1820 (1126-3385) | 1696 (1094-5182) | 4.3% | 0.95 |

Run 2 (20 runs, a busier machine, CPU 50-79%; bare itself 105-180):

| Command | bare | A | A2 | B | A/A spread | B/A |
|---|---|---|---|---|---|---|
| `--version` | 132 (64-432) | 466 (392-719) | 435 (350-1033) | 192 (98-1007) | 7% | 0.43 |
| `help` | 107 (66-603) | 479 (371-726) | 457 (365-1094) | 172 (94-414) | 4.8% | 0.37 |
| `limits` | 105 (78-360) | 480 (370-681) | 496 (409-751) | 243 (83-846) | 3.3% | 0.50 |
| `decisions 0150` | 180 (83-356) | 1717 (1514-3124) | 1916 (1498-3144) | 1438 (1129-2727) | 11.6% | 0.79 |

Verdicts (threshold 10%, named before the run):

- `--version` and `help`: **faster** (run 1). The ranges are apart (B 57-144 against A 262-693 and A2 254-620; B 62-226 against A 271-692 and A2 265-975), the ratios 0.22 and 0.26 are far beyond the A/A spread (14.5%, 5%) and the threshold. Run 2 shows the same direction (0.43, 0.37), but one slow B run each (up to 1007 ms) makes the ranges touch, so run 2 alone is a median-level gain only.
- `limits`: **can't decide**. Run 1: B 80-283 ms overlaps A 260-946 and A2 269-1037 (B's maximum is above both minimums); the ratio 0.33 is well past the A/A spread (1.8%), but the ranges rule gives no verdict. Run 2 (0.50) overlaps too.
- Within 0.1 s of bare (medians): `--version` and `help` yes in run 1 (+0 and +14 ms) and in run 2 (+60 and +65 ms). `limits` +25 ms in run 1, +138 ms in run 2, with overlapping ranges: **can't decide**.
- `decisions` and `autonomy`: **can't decide** (ranges overlap, medians differ less than the A/A spread). They are not startup-bound: `decisions 0150` starts 3 git processes (`ls-tree`, `for-each-ref`, `cat-file --batch`), `autonomy` 8. The brief's table showed 0 for `decisions`; that was wrong on this repository. The Completion box asking `decisions` within 0.1 s of bare is therefore not met here; its floor is 0152/C and D's.
- Compile cache (`module.enableCompileCache()` in front of the lazy build, `run/floor-cc.json` and `run/floor-cc2.json`, 15 and 30 runs, bare 190-210 ms, a loud machine): `--version` 229 vs 256/240, `limits` 236 vs 278/273; ranges overlap, A/A spread 7% and 1.7%, ratios 0.92 and 0.85: **can't decide**. Left out.
- Process counts unchanged: `test/process-budget.test.ts` passes with no budget changed.

## Readiness

Expected next to live; the same for every variant unless a column says otherwise (A, A2 and B ran from one process in interleaved rounds, so machine, data and reset are shared). Raw per-round CPU is in `run/floor-*.json`.

| Fact | Expected | A (base) | A2 (base again) | B (this strand) | bare |
|---|---|---|---|---|---|
| build | one base commit, B built from it plus this change | `29fd24be`, copy of `dist/` and `package.json` | same copy | `29fd24be` plus the change, `npm run build` (built from the working tree before it was committed as 839b4e6b: the same sources) | `node -e ""` |
| node, git | the same | node v26.13.0, git 2.55.0.windows.3 | same | same | same |
| data | this repository's worktree, same state | cwd = this checkout, no repository change during the runs | same | same | same cwd |
| reset | a fresh process per run, no warm state kept | fresh process per run; round 0 of each run discarded as warm-up of the OS file cache | same | same | same |
| order | interleaved, random | seeded random order per round (`order` in the JSON) | same | same | same |
| CPU load (other programs) | quiet (under about 10%) | **not met**: per round 35-65% (run 1), 50-79% (run 2), 34-93% (cc runs) | same rounds | same rounds | same rounds |
| other processes | none heavy | not recorded per run; seen running: T3 Code, Chrome, Spotify, Stream Deck, other node processes (agents) | same | same | same |
| free disk | enough | 390 GB on C: | same | same | same |
| power, thermal | mains, no throttling | desktop (no battery); thermal state not read | same | same | same |
| runtime config | defaults | no memory limit, default GC, no env set | same | same | same |

The machine was never quiet. The A/A spread (1.8-14.5% in run 1, 3-12% in run 2) is the measure of what that did; the verdicts above weigh against it, and a difference inside it is "can't decide".

## Docs

- `docs/development.md`: updated (a "Startup" bullet under "Measuring braid": how commands are loaded, the rule for new commands, the light shared modules; the output check also runs the edge commands).
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI help text: unchanged, no command, option or output changed.
- `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged.

## Impact

- components: `src/cli.ts`, the entry of every command and of the board service: every command now loads through a dynamic `import()`, and `run` is async (`rg` for importers of the CLI module: only `test/cli.test.ts` and `test/request-gaps.test.ts`, both through `dist/cli.js`; `boardHelp` and `helpText` stay sync).
- docs: `docs/development.md` (the startup rule and the edge commands).

## Verified

- Output unchanged on this repository: `node scripts/compare-braid-output.mjs --repo . --old <base dist> --new dist/cli.js`: 23 identical, 0 different, 0 can't decide (12 read commands and 11 edge commands, the old build read twice); `run/output-check-repo.txt`.
- Output unchanged on the generated fixture (scale 1): the same with `--fixture`: 23 identical, 0 different, 0 can't decide; `run/output-check-fixture.txt`.
- The check compares something: per-command line counts are printed (e.g. `list` 426 stdout lines, `inbox` 299, `help` 78) and a command that printed nothing on both sides is "can't decide" by 0152/A's rules; the 0152/A tests (`test/measure-verdict.test.ts`) cover the difference path.
- Unknown command, `--help`, no arguments, `view` of a missing id, a bad option, `pr`: same stdout, stderr and exit code (1, 1, 1, 1, 1, 2) in the edge commands above.
- Modules loaded per command, counted with a `--import` load hook on `dist/`: `--version` 6 (165 on the base build), `limits` 14, `decisions` 23.
- A CI test pins the property: `test/startup-modules.test.ts` fails when `braid --version` or `help` loads more than 6 modules (a hook lists the modules loaded under `dist/`; a third test checks that it counts more for `limits`).
- Gate: `npm run verify -- -Tests <set>` exit 0: typecheck, docs gate, 435 tests, 434 pass, 0 fail, 1 skipped, 394 s (before the new test, which passed on its own: 3 pass). The picker suggests every test because `src/cli.ts` is shared; as BRAID.md says, the full suite is left to CI. The set is 39 test files that spawn `dist/cli.js` or import the moved files (`cli`, `process-budget`, `thread-check`, `trace-events`, `trace`, `limits`, `decisions`, `edit`, `title`, `autonomy`, `inbox*`, `requests-*`, `programme*`, `projects`, `gate`, `wait`, `open`, `branches`, `board*` and others); nothing dropped.
- Timing: `run/floor-1.json`, `run/floor-2.json`, `run/floor-cc.json`, `run/floor-cc2.json`; the log's `Plan:`, `Measured:`, `Tried:` and `Found:` entries of 2026-12-11.

## Assumed or not checked

- `check`, `view`, `list`, `requests`, `status`, `facts` and `inbox` were not re-timed: they are git and gh bound (0152/C to E), so the ~0.25 s floor gain is inside their A/A noise. inferred.
- The machine was never quiet (35-90% CPU from other programs during all runs); small differences are can't decide, as above.
- Linux and the packed install were not run locally; CI runs both.

For later items:

- A command added later in 0152/F is imported inside its branch of `dispatch`, never at the top of `cli.ts`; the new Startup bullet in `docs/development.md` says so.
- Bundling to one file is not proposed: what remains is about 60-150 ms of module resolution for 6 to 23 files, so a bundle would gain at most that.

Needs the user: none
