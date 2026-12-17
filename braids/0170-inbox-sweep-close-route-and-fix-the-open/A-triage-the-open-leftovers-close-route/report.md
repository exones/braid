# Triage of the open leftovers

`triage.md` gives each open leftover one verdict with its evidence or note: 296 open at the start, plus three board items the PM added afterwards (2026-12-17-a6up, -cimn, -x4vc; all `fix 0170/D`), 299 rows. No product code, tests or docs changed, so no docs from BRAID.md `docs` are affected.

| verdict | rows |
| --- | --- |
| closed-fixed | 27 |
| closed-obsolete | 7 |
| route 0098 / 0092 / 0094 / 0036 / 0099 / 0097 | 20 / 14 / 14 / 5 / 5 / 4 |
| fix 0170/B / C / D / E / F | 10 / 16 / 7 / 13 / 16 |
| propose-small | 103 |
| propose | 38 |

Estimates: B 8.0 h, C 8.1 h, D 7.8 h (2.3 h own rows, 5.5 h for the three PM-assigned items), E 7.7 h, F 3.6 h. Each is about a day or less, so no split and no fast lane is needed.

`propose-small` is a real gap with no owner, about an hour or less, that is not in B to F: 103 rows, about 73 h (CLI and records 23 h, board 17.6 h, tests 13.9 h, metrics and trace 9.7 h, install 3.5 h, clean 3 h, the rest 2.2 h; table at the end of `triage.md`). The PM's decision (tall-window-lqre, A): they stay open for a later sweep, plan row P74; x7st moved to `propose` afterwards as a new CLI option. `propose` is what is too big, needs a format, skill or noticeable UI change or a user decision, a new feature, or nothing to fix yet.

Things the coordinator and PM should know:

- The braid branch is 43 commits behind `main` (it has neither 0171 nor 0172). The first round's file checks ran against that older tree while the table said `main`. All cited lines and the rows touching changed code are now checked against `main` at 07ea5339; that turned wlut into closed-fixed. A fix strand cut from the braid branch needs `main` merged in first.
- Recurring clusters among the proposals: lane state read from stale or unrecorded places (1gdq, eybz, o0s0, r2v7), `ci: []` blocking preset merges (1atj, kdaw), Install-Skills failing beside another braid process (nyqd, w82o), and `braid ci` answering from older commits (6qg2, khda).
- `braid clean --yes` running 30+ minutes silent (xmuk, odtj) is routed to 0098; it may be a hang, not only slowness.
- No row is routed to a braid that already has it in its brief; the routing is by the parent brief's ownership lines.

For later items: none beyond the `propose` and `propose-small` rows.
Needs the user: none

## Impact

no impact outside its own code

## Verified

- One row per leftover: `braid inbox --leftovers --no-fetch | wc -l` gave 296 at the start; the check script gives `rows 299, ids unique 299` (296 plus the three added ids).
- Every closed-fixed row names a commit or a file and line: the same script over `triage.md` prints `closed-fixed 27, without sha or path:line 0`.
- Each fix strand fits about a day: the per-strand table at the end of `triage.md`.
- Cited lines: every `path:line` in the table was printed from a detached checkout of `origin/main` (07ea5339) and read; files changed by 0171 and 0172 were searched again there.
- Closed-fixed rows whose entry names a docs file: only ob08 and as5q, both now `fix 0170/F` after reading the named text on `origin/main` (docs/board.md:167 and :371).
- Reproduced in a throwaway repository with the CLI built from the braid branch: an unreadable strand makes `braid launch` print `error: unexpected failure` (w3no, qt6g); `braid next` still returns that strand (pvku); `braid list --open` shows it as Planned (im93); `braid launch --help` is rejected (k3fv, iyeu); `braid log --file -` keeps both paragraphs (ykjg); a delegated-task thread's log is named `log-<date>-command3.md` (hb6t).
- `braid check --changed braid/0170-inbox-sweep-close-route-and-fix-the-open`: `braids OK: 164 braids, 308 strands` (one warning about the free preset, not from this change). No product code changed, so no gate.

## Assumed or not checked

- assumed: most `route` and `propose` rows rest on one `rg` for the named code or on the entry's own text, not a reproduction; rows whose text says "unverified" stay unverified.
- inferred: rows about a gap in a test or a doc were not mutation-checked or read in full.
- assumed: the reproductions hold on `main` too; they were run on the braid branch's build.
- assumed: rows naming code that 0171 and 0172 did not change were not searched again.
- assumed: the hours are rough estimates from the size of each change, not measured.
- not checked: the closed-fixed rows were not all run; the reviewer's 15-row sample is the second check.
