# 0187/E: clean, tidy step, install and tests

All 10 assigned leftovers are fixed, plus idea tcb5 (the coordinator added it with nyqd).

## What changed

| Id | Change | Commit |
| --- | --- | --- |
| w7fx | Reproduced: two records of a merged item on one folder held each other for ever. A record of a finished item (PR merged; a braid-level one also needs a Done braid) whose thread T3 answers about and reports not running no longer holds the folder. The one-run delay behind a research child's record is gone too. | 92305f59 |
| lflg | A record whose `thread show` got no answer keeps its record and checkout, whatever it holds (before: only a record with no folder). This also covers the kinds of dubq. | 92305f59 |
| asbp | The tidy step uses `working` for pending background tasks: a PR watch counts only while its PR's checks are pending; a PR the board didn't read still counts. The cached project id stays as it was (triage: not worth it). | 0366e762 |
| nyqd | `Install-Skills.ps1` waits up to 2 min for other braid commands that run the installed `cli.js`, tries `npm install -g` up to 3 times 15 s apart, and names the processes in the way when it fails. | 85de2845 |
| tcb5 (extra) | Before `npm install -g`, a `board` process of the installed package still running is stopped with its children. A checkout's `dist/cli.js board`, `board service …` calls and other processes are left alone. | 85de2845 |
| tzfe | The plan-only docs check runs the docs gate's CR and trailing-whitespace check on the changed `braids/` and `epics/` files. | 6074e2f3 |
| m34y | When a file under `braids/` or `epics/` is deleted or renamed, every tracked Markdown file is link-checked (not `inspiration/`, honouring the frozen and excluded entries). | 6074e2f3 |
| whvd | The one-hour story test is three tests with their own fixtures, each under the default limit (125 s, 172 s and 202 s here; 381 s as one test). | 6f162ecf |
| aoub | New test `test/board-nudge-queue.test.ts`. | 22edb7ac |
| ogzl | `test/board.test.ts` runs `braid check` on a copy of the fixture outside the repository (part 2; parts 1 and 3 were not worth it per triage). | cc1afd23 |
| 581j | New end-to-end test through `accept`; for it `Sources` gained `slowT3`, a test stand-in for the slow runner and its limit. | f4cff7a4 |

## Choices worth a look

- **w7fx narrows a keep rule of `braid clean`.** The brief says a new remove reason is a stop. I read this as no new reason: the folder goes for the existing one (a merged item's recorded checkout), and every other check still applies (running thread, T3 listing it for another thread, uncommitted or unpushed work). The leftover can't be fixed without it. Say if you want it dropped.
- **m34y checks more than triage said** (all tracked Markdown, not only `braids/` and `epics/`): `docs/` and `README.md` link into `braids/`, so a rename could break `main` through them.
- **tcb5 also stops a board you started by hand** from the installed package; `docs/board.md` said such a board keeps running and now says otherwise.
- **asbp:** `tidy.ts` changed only in `untouchable()`, one new `TidyInput` field (`work`) and the caller that fills it.

## Likely conflicts

- `src/commands/clean.ts` with `origin/braid/0088/H-braid-doctor-and-the-board-show-leftover`: it changes `reviewThreads` (signature, an ask-again block just above the line lflg changes, `named(...)` with a reason) and the `reviewThreads` call that passes `others`. Whoever lands second keeps both: ask again first, then keep on no answer.
- `src/commands/clean.ts` with `origin/braid/0097/B-braid-clean-ends-in-seconds`: it changes the T3 runner set-up in `cleanRun`; no overlapping lines seen.
- `src/board/tidy.ts` with 0088/E: kept to the lines above.

## Docs

- `docs/cli.md`: updated (`braid review`'s guard sentence; two rows of "What it never removes").
- `docs/board.md`: updated (the tidy step's busy sentence; the update steps of the board service).
- `docs/development.md`: updated (the fast-path docs check).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help text, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Impact

- components: `braid clean` keeps a record and checkout T3 didn't answer about, and removes a folder two finished records share; the board's tidy step settles threads whose only pending task is a finished PR watch.
- install: `Install-Skills.ps1` stops the installed board's left processes, waits, retries; new parameters `-WaitSeconds`, `-RetrySeconds` and two process test seams.
- components: the CI fast path (`Test-PlanDocs.ps1`) is stricter.
- docs: the three files above.

## Verified

- Gate: `npm run verify -- -Tests <21 files>` (all `test/clean-*`, start-clean, done-record, reviews, sprinters, writing-reads, board-tidy, board, board-nudge-queue, done-accept-t3, coordinate): docs gate, typecheck and build passed; 254 tests, 252 passed, 2 failed, both in the new `clean-records.test.ts` from a wrong T3 mock (it gave the parent thread the child's branch). Mock fixed, then `npm run verify -- -Tests test/clean-records.test.ts`: passed, 3 of 3.
- The picker suggested every test (`scripts/` and Pester files changed). I ran the set above instead: the tests of the changed modules and their spawners; the rest is left to CI. The quick gate runs no Pester, so the two suites ran by `scripts/Test-Pester.ps1`: `Install-Skills.Tests.ps1` 36 passed, 0 failed; `Test-PlanDocs.Tests.ps1` 7 passed, 0 failed.
- Red on the old code: `clean-records.test.ts` "w7fx: two records…" and "lflg: …" (old `clean.ts`); `board-tidy.test.ts` "a PR watch holds a thread only while…" (old `tidy.ts`); the two new `Test-PlanDocs` cases, whitespace and deleted file (old script).
- aoub's test fails when the built `programme.js` treats a queue line as a wait; 581j's test fails when the built `coordinate.js` never picks the slow reach (temporary edits of `dist/`, rebuilt after).
- On this machine the installed board's processes run `…/node_modules/@exones/braid/dist/cli.js" board --service …`, which the script's path and `board` match cover (a read-only process listing).

## Assumed or not checked

- assumed: the new `Install-Skills` tests fail on the old script, by construction (it has none of the parameters they pass); not run.
- inferred: stopping the left board lets Volta replace the package folder, as in tcb5's account; no real install or process stop was run (not allowed here).
- not checked: the default process listing and `Stop-Process` path of the script; the tests replace both.

For later items: none.

Needs the user: none.
