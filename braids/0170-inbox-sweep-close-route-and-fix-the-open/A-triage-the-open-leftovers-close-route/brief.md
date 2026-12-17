---
id: '0170/A'
title: "Triage the open leftovers: close, route, assign"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 10
---

## Goal

Decide what happens to every open leftover in braid's inbox, with evidence, in one reviewable table. No product code changes in this strand.

Expected size: `triage.md` of about 280 rows, plus a short report.

## Start here

- `braid inbox --leftovers --no-fetch` (ideas are out of scope), then `braid inbox show <id>` per entry: its full text, source and links.
- The parent brief's "Already decided": the owner braids and what each owns (`braid view 0094`, `0098`, `0097`, `0099`, `0036`, `0092` for their goals).
- `git log --oneline origin/main` and `rg` over `src/`, `web/`, `test/`, `docs/`, `scripts/` to check whether a gap still holds. Check the code a leftover names, not every file.

## Change

- `braids/0170-…/A-…/triage.md`: one row per open leftover at the start: id, area (clean, CLI and records, board, tests, docs and comments, skills, install, metrics and trace, performance, other), title, verdict, evidence or note. Verdicts:
  - `closed-fixed`: the gap no longer holds; evidence is the commit sha that fixed it or the file and line on main that shows it.
  - `closed-obsolete`: the code or feature it names is gone or changed so it no longer applies; one-line reason.
  - `route <braid>`: owned by 0094, 0098, 0097, 0099, 0036 or 0092; one-line note for that braid's coordinator.
  - `fix 0170/<B|C|D|E|F>`: small (up to about an hour each), with no owner, in that strand's area: B `braid clean`; C the CLI and the records (requests, waits, holds, answers, log, launch, facts, install script); D the board (web UI and the board server's own behaviour); E tests and flaky tests (timing under load, missing test gaps whose code is otherwise right); F docs and stale code comments.
  - `propose`: too big for a strand and no owner; a sentence for the PM.
  Leftovers that duplicate each other share a verdict and name each other.
- At the end of `triage.md`: counts per verdict and per fix strand, and an estimate per fix strand in hours. A strand over about a day: say where to split it.

## Already decided

- See the parent brief. Skill, AGENTS.md, CLAUDE.md and BRAID.md text: route 0092 (or 0036 for coordinator behaviour), never fix here.
- The worker doesn't drop, take or pass inbox entries; the coordinator applies the table after this strand merges.
- Look lean: a title that clearly names code still on main needs one `rg`, not a full read.

## Out of scope

- Changing product code, tests or docs. Ideas.

## Completion

- [x] `triage.md` has one row per leftover open at the strand's start, each with one verdict and its evidence or note
  Proof: the report gives the open count at the start (`braid inbox --leftovers --no-fetch | wc -l` and its output) and the row count of `triage.md`; they match.
- [x] Every `closed-fixed` row names a commit or a file and line on main
  Proof: a script over `triage.md` finds no `closed-fixed` row without a sha or `path:line`; its output in report.md's Verified section.
- [x] Each fix strand's list fits about a day, or the report says where to split it
  Proof: the per-strand counts and estimates at the end of `triage.md`.
- [x] braid check passes (no product code changes, so no gate)
  Proof: `braid check --changed <braid branch>` output in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Read every leftover (dumped to one file), check the code each names on main (07ea5339) with one rg, reproduce the CLI ones that are cheap to run, then write triage.md from a verdict data file with a script that requires exactly one row per leftover.
