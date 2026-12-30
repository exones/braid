---
id: '0201/C'
title: "Merged strands and flow of every project"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0201/A']
order: 30
---

## Goal

Usage per merged strand, the By braid table and the flow times cover every project on the board and follow the programme filter, and two projects' equal numbers never mix.

Expected size: about 400 lines in 9 files, half of it tests.

## Start here

- `../brief.md`: fault 4.
- `src/commands/stats-metrics.ts` (`loadItemFacts`: one checkout), `src/commands/times.ts` (`prsByItem`: `gh pr list --limit 1000`), `src/board/item-facts.ts` and its worker (kept 5 minutes).
- `src/trace/metrics-items.ts` (`mergedStrandSpend`, `fixRounds`), `src/trace/metrics-events.ts` (`flowTimes`), `src/trace/compare.ts`.
- `src/board/metrics-page.ts` (`groupOf`, `braidRows`, `drillOf`), `src/trace/stats.ts` (`keyOf`), `web/src/MetricsBraids.tsx`.
- What 0201/A left: the function that reads every listed project's plans.

## Change

1. **An item fact names its project and programme.** The facts are read for every listed project, and for the checkout the command runs in when it isn't listed. The programme comes from the project's own plans; a plan always wins. When no plan of its project names a braid, its item takes the programme its own calls carry in that project, if they carry exactly one; with none or several it has no programme (2026-12-26, the coordinator).
2. **Match on project and id** wherever a call meets an item: usage per strand, fix rounds, the By braid table and its opened rows.
3. **`flow` follows the programme and project filters**, for the item times as well.
4. **Two projects in one range:** the By braid rows and `--by braid|strand` name the project ("web 0138") when the range holds more than one; with one project they look as today. `--json` has the project as a field of its own.
5. **A project that can't be read is named** ("no strands from X: …") on the page and in `braid stats`, and the others still count.
6. **GitHub's limits:** the page asks for each project at most every 5 minutes and only while it is in use, one project after another. If a list comes back as long as the limit asked for, older pull requests may be missing: the figure says so.

- Shared: `ItemFact`, `keyOf`, `loadItemFacts`, used by the CLI, the page and the comparison.

## Already decided

- The figure stays what it is: usage tied to the strand itself, without its coordinator and PM. The label says so.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "another project", "programme X".
- **The real trace database is read-only for you.** Any command of your build that opens it for writing migrates it, and the installed braid then refuses it as newer; almost every braid command does, because it records an event. Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.
- 0141's rule stays: no request waits for `git` or `gh`.

## Out of scope

- Splitting coordinators' usage over strands.
- Reading pull requests another way (an idea in the inbox).

## Plan

1. `loadItemFacts` reads every listed project (plus the checkout when not listed), one after another: each fact carries `project` (repository name, as `threads.project`) and `programme` (from that project's plans); unreadable projects and a PR list cut at 1000 come back as notes.
2. `EffectiveCall` gets `project`; strand spend, fix rounds, By braid rows, drill and the flow events match on project and id; names are prefixed only when the range holds more than one project.
3. `flow` item times filtered by the programme and project filters; notes shown under the figures (CLI, `--json`, page).
5. Fix round: a braid no plan names takes its calls' one programme (cost, fix rounds, By braid, flow); a goal's own pull request is no strand; fixed texts instead of error messages; the pending state on By braid and Control.
4. Tests: two repositories with equal ids; unreadable project; cut list. Then a corrected copy of the real database, pictures, docs.

## Completion

- [x] Two projects with the same braid and strand numbers have separate figures, in the tile, the table, an opened row and `braid stats`
  Proof: a test with two repositories and equal ids; it fails on today's code.
- [x] The same command gives the same strands from two different checkouts
  Proof: a test; and on a corrected copy of the real database `braid stats --metric cost-per-strand` for the other project's main programme, from both checkouts: equal, and close to the 36 strands with a mean of 13.0M the study found from that project's own checkout. Today, from this one: 4 strands, 21M.
- [x] Flow times under a programme count only its items
  Proof: a test, and on the copy the number of items with and without the filter.
- [x] A project that can't be read, and a list cut at its limit, are said and stop nothing
  Proof: a test for each.
- [x] The page opens as fast as before
  Proof: `test/metrics-speed.test.ts` passes unchanged in CI.
- [x] The By braid table reads well with one and with two projects
  Proof: pictures on made-up data in the PR, phone and desktop width.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
