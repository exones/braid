---
id: '0201/E'
title: "Docs: The usage figures can be trusted"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0201/A', '0201/B', '0201/C', '0201/D', '0201/F', '0201/G', '0201/I', '0201/J']
order: 90
---

## Goal

The docs say what the figures mean now, as one whole.

Expected size: about 80 lines in 6 files.

## Start here

- Everything the braid changed, from 0201/A on, and the reports of its strands.
- `docs/board.md` ("Metrics"), `docs/cli.md` (tracing, `braid stats`), `docs/getting-started.md`, `README.md` (tracing), the help text in `src/cli.ts`.
- `docs/decisions.md`: D0132.2 (weights), D0132.4 (weekly share), D0132.5, D0132.6 (the comparison), D0132.7 (it calls the reacting share about 1.2 times too high; it was over 3 times for PMs).

## Change

- Bring the docs named in `BRAID.md` up to date for the whole braid: what each figure counts and leaves out, the ratio's definition and the date it changed, how to read it (per week, beside usage by role and per merged strand), `braid trace repair`, points of the weekly allowance over several windows, the weights and their sources.
- Left from 0201/A: `docs/cli.md` says the trace database has schema version 1; name the present one or none. The way back from the repair's backup also loses the limit snapshots and the pace's decision log written after it (`docs/cli.md` and the text in `src/trace/repair.ts`).
- Left from 0201/J (A PM session keeps the programme its title names): `docs/cli.md` doesn't say that a PM title naming one programme also outranks an already tied session where the row's braid number is listed in a plan; and a second repair can still find work in one rare case (leftover 2026-12-26-bf2a), so "A second run finds nothing" is true only without it.
- Left from 0201/I (Paperwork: messages per merged strand, no reacting share) and the early repair of 2026-12-26 (the braid's log): `docs/cli.md` says that `trace.json` holds the database's full path, so a scratch home with a copied `trace.json` still writes to the real database (leftover 2026-12-26-gmx9), and that the repair's backup is already at the new build's schema, so an older braid can't read it (leftover 2026-12-26-h0il). Figures by programme on stored data need `braid trace repair --write`.
- Decision rows for what this braid decided, with the old ones marked as replaced and dated lines in `docs/decisions-history.md`.

## Already decided

- A reader learns in one place what the coordination ratio is and that it also improves when workers waste more.
- Nothing names another project, its client or its programmes.

## Out of scope

- Skills, `AGENTS.md`, `CLAUDE.md` and `BRAID.md`.

## Plan

1. A "Reading the figures" section in `docs/cli.md` is the one place; board, getting-started and README link it.
2. The repair's losses, older-braid backup, copied `trace.json`, the title rule and the second-run exception in `docs/cli.md`; losses in `src/trace/repair.ts`.
3. Help text wording, decision pointers and a history line.

## Completion

- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; the link check passes.
- [x] The help text and the docs use the same words as the page
  Proof: the texts side by side in report.md.
- [x] Usage per merged strand leaves out coordinator and PM usage, also of a story without strands
  Proof: a new test in `test/trace-metrics.test.ts` fails before the change and passes after.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
