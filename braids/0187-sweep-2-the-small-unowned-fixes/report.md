# 0187: Sweep #2: the small unowned fixes

## What changed

The open leftovers were checked against `main` one by one, and only the ones still true and worth fixing were fixed. Of 206 entries, 57 were kept, 119 dropped, 17 routed to the braids that own them, and 13 proposed to the PM (`triage.md`).

- **0187/A (Done, PR and CI reads come out right), PR #647:** 9 leftovers. An old open PR past the 500 newest is found again, a finished item reads Done, and `braid ci` and `braid pr wait` no longer report the wrong commit's checks.
- **0187/B (Unreadable briefs and the CLI's guards), PR #654:** 12 leftovers. An unreadable brief is shown as unreadable and never offered or launched. `braid drop` refuses when GitHub or T3 can't be read, unless `--force`. `--help` works on every command.
- **0187/C (CLI wording and small records), PR #659:** 12 leftovers. A lone letter on a request without options is refused. Two threads no longer share a log file (D35 amended).
- **0187/D (Board leftovers), PR #665:** 11 leftovers. Go all no longer tells a coordinator it was put back in the queue. A demo board reads no real trace data. A PM whose turns fail isn't nudged every cycle.
- **0187/E (clean, tidy step, install and tests), PR #664:** 9 of its 10 leftovers and idea 2026-12-18-tcb5. `Install-Skills.ps1` stops the installed package's left board, waits for running braid commands and retries. `braid clean` keeps a checkout when T3 didn't answer about its agent. The plan-only CI check is stricter.
- **0187/G (PR lookups stay cheap past 500 PRs), PR #662:** added while running. It bounds a lookup 0187/A had introduced and fixes two related leftovers.
- **0187/F (Docs), PR #674:** 3 doc leftovers and the docs pass over all of the above.
- **0187/I (The board can drop anyway when GitHub or T3 can't be read), PR #682:** added after the final PR's review. The board offers Drop anyway for `braid drop`'s new refusals too.
- **0187/J (Drop names what still runs, and board service refuses unknown arguments), PR #695:** added after the PM's live check. With GitHub or T3 unreadable, `braid drop` first names what it knows is running or open. Every `braid board service` subcommand refuses unknown arguments, and `-h` only prints help; before, `remove -h` removed the board's Windows task.
- **0187/K (The installer stops only the board's own processes), PR #703:** added after the PM's second live check. 0187/E's stop found the board's children by parent id alone, and Windows reuses ids, so it could have force-stopped an unrelated program. A child now counts only if it was created no earlier than its parent, at every level, and each process is read again right before its stop. When in doubt it is left running, and the output says what was stopped and what wasn't. Fixes leftover 2026-12-22-dt71.

Not in this braid: 2026-12-13-w7fx (two finished records on one folder hold each other for ever). It makes `braid clean` delete folders it keeps today, so it became its own strand, 0187/H (clean lets go of a folder only finished records hold), and was dropped here on the PM's word; PR #669 is closed unmerged. 0088 (braid tidies up after itself in T3) takes the work from the branch `braid/0187/H-clean-lets-go-of-finished-records`. The leftover is open again until 0088 takes it.

## Completion

1. **Every keep row is fixed or accounted for.** The counts match `triage.md`: A 9, B 12, C 12, D 11, E 10, F 3. Each strand's report maps its ids. Three exceptions: w7fx (E) is not fixed here and is open again for 0088; tegb's optional half needed nothing, since `braid strand new` already takes `--dep` and `--order`; the second half of bzh6 (match a plan row to its braid number) is leftover 2026-12-22-hnha.
2. **The inbox matches `triage.md`.** A script compared every open entry with the 206 rows on 2026-12-23: no dropped, kept or routed id was open, and all 13 proposals still were. Since then w7fx was reopened on purpose.
3. **The PM has the routed and the proposed rows.** Sent with the plan and approved (noisy-carrot-vmzs). The routed rows are taken into 0088, 0089, 0092, 0093, 0094, 0097 and 0098.
4. **Docs.** 0187/F's report lists each doc as updated or unchanged; 0187/I, 0187/J and 0187/K updated the docs for their own changes.

## Decisions

- **noisy-carrot-vmzs (the PM):** the plan and the triage.
- **round-violin-9gdt (the PM):** D35, only a thread id ending in a full UUID keeps its first 8 characters as the log name; every other id is hashed.
- **quick-donkey-11bs (the user):** the new cache file `.braid/head-lookups.json` stays (D0187.1).
- **The PM, 2026-12-22:** w7fx is a data case and is split off. **2026-12-23:** it leaves this braid and goes to 0088.

The rest: `braid decisions 0187`.

## Impact

- **Components:** the `braid` CLI (reads, refusals, wording, `--help`), the board (queue, nudge, Metrics, Hold and Continue dialogs, tidy step, PR reads) and the plan-only CI check, which is stricter. Handled.
- **Data:** a new cache file `.braid/head-lookups.json`, safe to delete. New log files of some threads get hashed names. Nothing is migrated. After the upgrade an already nudged, quiet PM may be nudged once more.
- **Install:** `Install-Skills.ps1` now stops the installed package's own board and that board's child processes, also a board started by hand. It leaves running whatever it can't prove is the board's own, and names it. **Follow-up, the PM:** the first real install after the merge is its live check.
- **Upgrade:** existing briefs, logs, records and state load unchanged. Handled.
- **Docs:** handled in 0187/F.
- **Client communication:** no skill changes, so running coordinators need no news. `braid drop` now refuses when a source is down.

## Verified

- Every strand was reviewed independently, with nothing blocking at its merged head, and CI was green on Ubuntu and Windows at each of those heads: #647 at e27f99a, #654 at 5a55a1a, #659 at f5191ee, #662 at c565c7f, #665 at a7241e5, #664 at d7361ac, #674 at 6350cdb, #682 at bc06555, #695 at 78f8057, #703 at c125486.
- The installer's Pester suite passes with 0187/K, and 11 of its new cases fail on the script before it (the strand's report). Reading the real process list, without a stop, gave a creation time for all 984 processes.
- A throwaway script (not in the repository) compared the inbox with `triage.md` before w7fx was reopened: "triage rows 206 { keep: 57, drop: 119, propose: 13, route: 17 }", "open but dropped, kept or routed in triage: none", "proposals still open: 13 of 13".

## Assumed or not checked

- `Install-Skills.ps1` never stopped a real process: its tests use made-up process tables and a stop that only logs.
- Creation times could be an hour off in the clock hour that repeats when summer time ends, so an older process with a reused id could look like the board's child in that hour (2026-12-23-xg67, reasoned in review, not reproduced). The non-Windows listing wasn't run.
- No `braid board service` command was run for real: its new refusals are shown with a fake `schtasks` only.
- The board's Drop anyway button was not clicked in a browser; a test ties its rule to the messages `braid drop` throws.
- `braid usage --source t3`'s provider instance was not measured against a real T3 database (0187/D), and the answer of `gh pr list --head … --state merged` was never read from real GitHub (0187/A).
- The behaviour past 500 PRs is tested against a fake `gh`, not a real repository of that size.
- The `pm/*` ref watch on Linux is covered by one test on CI; a missed change shows at the next 30-second refresh.
- Workers ran chosen test files locally, because the machine was overloaded. CI ran the full suite.

## For later

Leftovers noted from the reviews, open in the inbox: 3iaq, oqqt (B); b0j1, frln (C); hnha, l6it, qo4v (D); i5ou (G); uln9, g2uu (H's reviews, both about `braid clean` on `main` today); mb9h (I's merge, `braid accept` and stacked PRs); iz4i (J's review, `install --host` takes any word); zm61, xg67 (K's review, the installer's output and creation times); icb2, as9c, towc, 64on (the PM's live check). Reopened: 2026-12-13-w7fx, for 0088.
