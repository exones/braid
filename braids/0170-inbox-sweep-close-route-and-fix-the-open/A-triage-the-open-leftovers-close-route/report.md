# Triage of the open leftovers

`triage.md` gives each open leftover one verdict with its evidence or note: 296 open at the start, plus three board items the PM added afterwards (2026-12-17-a6up, -cimn, -x4vc; all `fix 0170/D`), 299 rows. No product code, tests or docs changed, so no docs from BRAID.md `docs` are affected.

| verdict | rows |
| --- | --- |
| closed-fixed | 29 |
| closed-obsolete | 8 |
| route 0098 / 0092 / 0094 / 0036 / 0099 / 0097 | 20 / 14 / 14 / 5 / 5 / 4 |
| fix 0170/B / C / D / E / F | 10 / 15 / 7 / 12 / 14 |
| propose | 142 |

Estimates: B 8.0 h, C 7.6 h, D 7.8 h (2.3 h own rows, 5.5 h for the three PM-assigned items), E 7.2 h, F 3.4 h. D is just under a day with them, so no split and no fast lane is needed.

Things the coordinator and PM should know:

- The strands are full. 142 rows are `propose`: many are small real gaps with no owner that did not fit B to E, so the proposal list is long. The PM may want a second sweep or a metrics polish braid (metrics and trace have no owner among the six).
- Recurring clusters among the proposals: lane state read from stale or unrecorded places (1gdq, eybz, o0s0, r2v7), `ci: []` blocking preset merges (1atj, kdaw), Install-Skills failing beside another braid process (nyqd, w82o), and `braid ci` answering from older commits (6qg2, khda).
- `braid clean --yes` running 30+ minutes silent (xmuk, odtj) is routed to 0098; it may be a hang, not only slowness.
- No row is routed to a braid that already has it in its brief; the routing is by the parent brief's ownership lines.

For later items: none beyond the `propose` rows.
Needs the user: none

## Impact

no impact outside its own code

## Verified

- One row per leftover: `braid inbox --leftovers --no-fetch | wc -l` gave 296 at the start; the check script gives `rows 299, ids unique 299` (296 plus the three added ids).
- Every closed-fixed row names a commit or a file and line: the same script over `triage.md` prints `closed-fixed 29, without sha or path:line 0`.
- Each fix strand fits about a day: the per-strand table at the end of `triage.md`.
- Reproduced in a throwaway repository with the built CLI (main 07ea5339): an unreadable strand makes `braid launch` print `error: unexpected failure` (w3no, qt6g); `braid next` still returns that strand (pvku); `braid list --open` shows it as Planned (im93); `braid launch --help` is rejected (k3fv, iyeu); `braid log --file -` keeps both paragraphs (ykjg); a delegated-task thread's log is named `log-<date>-command3.md` (hb6t).
- `braid check --changed braid/0170-inbox-sweep-close-route-and-fix-the-open`: `braids OK: 164 braids, 308 strands` (one warning about the free preset, not from this change). No product code changed, so no gate.

## Assumed or not checked

- assumed: most `route` and `propose` rows rest on one `rg` for the named code or on the entry's own text, not a reproduction; rows whose text says "unverified" stay unverified.
- inferred: rows about a gap in a test or a doc were not mutation-checked or read in full.
- assumed: the hours are rough estimates from the size of each change, not measured.
- not checked: the closed-fixed rows were not all run; the reviewer's 15-row sample is the second check.
