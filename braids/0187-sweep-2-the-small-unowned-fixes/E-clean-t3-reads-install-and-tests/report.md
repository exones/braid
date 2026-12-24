# 0187/E: clean, tidy step, install and tests

9 of the 10 assigned leftovers are fixed, plus idea tcb5 (the coordinator added it with nyqd). w7fx moved to 0187/H.

## What changed

| Id | Change | Commit |
| --- | --- | --- |
| w7fx | Moved to 0187/H: the user decides. | none here (92305f59 also carried it; its w7fx part is undone in this PR) |
| lflg | A record whose `thread show` got no answer keeps its record and checkout, whatever it holds (before: only a record with no folder). This also covers the kinds of dubq. | 92305f59 |
| asbp | The tidy step uses `working` for pending background tasks: a PR watch counts only while its PR's checks are pending; a PR the board didn't read still counts. The cached project id stays as it was (triage: not worth it). | 0366e762 |
| nyqd | `Install-Skills.ps1` waits up to 2 min for other braid commands that run the installed `cli.js`, tries `npm install -g` up to 3 times 15 s apart, and names the processes in the way when it fails. | 85de2845 |
| tcb5 (extra) | Before `npm install -g`, a `board` process of the installed package still running is stopped with its children. A process counts only when the installed `cli.js` is node's script (nothing before it but the node or cmd launcher), with runs of separators read as one (`npm\\node_modules`, as npm's `braid.cmd` starts it). A checkout's `dist/cli.js board`, `board service …` calls and command lines that only mention the path are left alone. | 85de2845 |
| tzfe | The plan-only docs check runs the docs gate's CR and trailing-whitespace check on the changed `braids/` and `epics/` files. | 6074e2f3 |
| m34y | When a file under `braids/` or `epics/` is deleted or renamed, every tracked Markdown file is link-checked (not `inspiration/`, honouring the frozen and excluded entries). | 6074e2f3 |
| whvd | The one-hour story test is three tests with their own fixtures, each under the default limit (125 s, 172 s and 202 s here; 381 s as one test). | 6f162ecf |
| aoub | New test `test/board-nudge-queue.test.ts`. | 22edb7ac |
| ogzl | `test/board.test.ts` runs `braid check` on a copy of the fixture outside the repository (part 2; parts 1 and 3 were not worth it per triage). | cc1afd23 |
| 581j | New end-to-end test through `accept`; for it `Sources` gained `slowT3`, a test stand-in for the slow runner and its limit. | f4cff7a4 |

## Choices worth a look

- **m34y checks more than triage said** (all tracked Markdown, not only `braids/` and `epics/`): `docs/` and `README.md` link into `braids/`, so a rename could break `main` through them.
- **tcb5 also stops a board you started by hand** from the installed package; `docs/board.md` said such a board keeps running and now says otherwise.
- **asbp:** `tidy.ts` changed only in `untouchable()`, one new `TidyInput` field (`work`) and the caller that fills it.

## Likely conflicts

- `src/commands/clean.ts` with `origin/braid/0088/H-braid-doctor-and-the-board-show-leftover`: it adds an ask-again block just above the line lflg changes and a reason to `named(...)`. Whoever lands second keeps both: ask again first, then keep on no answer.
- `src/commands/clean.ts` with `origin/braid/0097/B-braid-clean-ends-in-seconds`: it changes the T3 runner set-up in `cleanRun`; no overlapping lines seen.
- `src/board/tidy.ts` with 0088/E: kept to the lines above.

## Docs

- `docs/cli.md`: updated (one row of "What it never removes").
- `docs/board.md`: updated (the tidy step's busy sentence; the update steps of the board service).
- `docs/development.md`: updated (the fast-path docs check).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help text, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Impact

- components: `braid clean` keeps a record and checkout T3 didn't answer about; the board's tidy step settles threads whose only pending task is a finished PR watch.
- install: `Install-Skills.ps1` stops the installed board's left processes, waits, retries; new parameters `-WaitSeconds`, `-RetrySeconds` and two process test seams.
- components: the CI fast path (`Test-PlanDocs.ps1`) is stricter.
- docs: the three files above.

## Verified

- Gate after the review fixes: `npm run verify -- -Tests <16 files>` (all `test/clean-*`, start-clean, done-record, reviews, sprinters, writing-reads): docs gate, typecheck and build passed; 188 tests, 188 passed.
- Gate before them, for the files those fixes don't touch: board-tidy, board, board-nudge-queue, done-accept-t3 and coordinate passed (in the first 21-file run, whose only 2 failures were a wrong mock in the then new w7fx tests).
- The picker suggested every test (`scripts/` and Pester files changed). I ran the sets above instead: the tests of the changed modules and their spawners; the rest is left to CI. The quick gate runs no Pester, so the two suites ran by `scripts/Test-Pester.ps1`: `Install-Skills.Tests.ps1` 37 passed, 0 failed; `Test-PlanDocs.Tests.ps1` 7 passed, 0 failed (unchanged since).
- Red on the old code: `clean-records.test.ts` "lflg: …" (old `clean.ts`); `board-tidy.test.ts` "a PR watch holds a thread only while…" (old `tidy.ts`); the two new `Test-PlanDocs` cases, whitespace and deleted file (old script).
- The matching function alone, old script against new, on two sample lines: the old one missed the doubled separator and matched the mention; the new one matches the first only.
- On this machine, a read-only run of the script's listing and matching functions finds the 3 board processes of the installed braid (`node …` and `"cmd.exe" /C node …`), as many as have `cli.js board` in their line.
- aoub's test fails when the built `programme.js` treats a queue line as a wait; 581j's test fails when the built `coordinate.js` never picks the slow reach (temporary edits of `dist/`, rebuilt after).

## Assumed or not checked

- assumed: the new `Install-Skills` tests fail on the old script, by construction (it has none of the parameters they pass); not run.
- inferred: stopping the left board lets Volta replace the package folder, as in tcb5's account; no real install or process stop was run (not allowed here).
- not checked: the script's `Stop-Process` path; the tests replace it. The Windows process listing ran read-only here, the non-Windows one (`Get-Process`) not at all.

For later items: the review's two notes on the w7fx code, for 0187/H: "not running" should use `LIVE_STATUSES` (a queued or starting child is live too), and the braid-level guard (early PR merged, braid not Done) needs a test.

Needs the user: none.
