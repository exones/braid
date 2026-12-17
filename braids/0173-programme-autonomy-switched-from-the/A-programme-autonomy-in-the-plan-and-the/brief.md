---
id: '0173/A'
title: "Programme autonomy in the plan and the CLI"
status: Planned
labels: ["kind:story", "tier:L", "ask:architecture"]
dependencies: []
order: 10
---

## Goal

The programme's autonomy as data and one CLI call: an `autonomy:` value in the plan file's front matter with an optional until-time and then-preset, `braid programme autonomy` to set and print it, the effective preset at any moment, and `braid accept --merge --programme` that merges into `main` only while that preset has `merge: all`. The board (0173/B) and the skills (0173/C) build on it.

Expected size: about 500 lines in 10 files, tests included.

## Start here

- `.agents/skills/braid-pm/references/plan-format.md`: the plan front matter and its rules (unknown keys are errors).
- `src/braids/plan.ts`: `parsePlan`, `setQueue` (how one front-matter value is rewritten in place).
- `src/braids/planqueue.ts`: `editQueue` through `writeBranch`: one commit on `origin/pm/<slug>`, redone on a moved tip, the PM's worktree left alone. The autonomy write follows it.
- `src/commands/programme.ts`: `braid programme close`; `autonomy` becomes its second subcommand.
- `src/braids/autonomy.ts`, `src/braids/presets.ts`, `src/commands/autonomy.ts`: presets, the project default, `braid autonomy`.
- `src/commands/done.ts`: `braid accept`, its `--merge --preset` checks and its CI evidence (the `ci: none` refusal).
- The leftovers 2026-12-16-kdaw and 2026-12-12-1atj (`braid inbox show <id>`).

## Change

- Plan front matter: `autonomy: <preset> [until <ISO time with offset> [then <preset>]]` on one line (one key, so one write changes one line; `then` only with `until`). `braid check --plan` checks the preset names exist and the time parses. An older braid CLI refuses the key, as with `queue:`: note it in plan-format.md.
- `braid programme autonomy <slug>`: prints the stored value, the effective preset now and when it changes. `braid programme autonomy <slug> <preset> [--until <time>] [--then <preset>] [--by user|pm]`: checks the presets exist, `--then` needs `--until`, the time is in the future (the time forms `braid wait --until` takes, plus ISO), writes one commit to `pm/<slug>` that changes the `autonomy:` line and appends a dated line to the plan's change log (`<date> autonomy: <old> → <new>, by <who>`); `none` removes the key.
- One function for the effective preset of a programme at a time, shared by the CLI, `braid autonomy` and the board.
- `braid autonomy <number>` of a braid that is a programme's row adds `Programme: pm/<slug> runs on <preset> [until … then …]`.
- `braid accept <id> --head <sha> --review <link> --merge --programme`: a story's or final PR into `main`; refused unless the braid is a row of a running programme whose effective preset (read from `origin/pm/<slug>`, fetched) has `merge: all`, naming the preset and its until-time; the same evidence as `--preset` (review, CI, boxes, report, mergeable, head); records the programme, preset and until-time with the acceptance.
- `ci: []` (2026-12-16-kdaw, 2026-12-12-1atj): it means the PR's reported checks, as `braid pr wait` reads it with no names (decided by the user); make every refusal for missing CI name the fix (`ci: checks: [<names>]`); `braid check` warns on `ci: []`.
- Shared: `parsePlan` and the plan front matter, read by the board (`src/board/plans.ts`, `src/board/programme.ts`) and `braid check --plan`; `braid accept` (`src/commands/done.ts`).

## Already decided

- See the braid's "Already decided": one key in the plan front matter, computed at read time, the default when absent, `--programme` as the merge check.
- No new state file or record kind; the change log line is the history.

## Out of scope

- The board control and the board's message to the PM (0173/B); skill and `AGENTS.md` text (0173/C).

## Completion

- [ ] The plan parser reads, writes and checks the `autonomy:` value; a plan without it reads as before
  Proof: unit tests for parse, write and `braid check --plan` (good value, unknown preset, bad time, `then` without `until`); the existing plan tests pass unchanged.
- [ ] `braid programme autonomy` sets and prints the programme's autonomy with one commit on `pm/<slug>` that changes the `autonomy:` line and adds one change-log line, without touching a worktree that has the branch checked out
  Proof: a test on a temporary repo with a bare remote and a worktree on `pm/<slug>`: one commit on `origin/pm/<slug>`, its diff those two lines, the worktree unchanged; a concurrent queue write is kept.
- [ ] The effective preset follows the until-time: before it the set preset, after it the then-preset or the project default
  Proof: unit tests with a fixed clock either side of the time.
- [ ] `braid accept --merge --programme` merges only while the effective preset has `merge: all`
  Proof: tests: free merges; steady, careful, a past until with `then: steady`, a braid in no programme, and a stopped programme refuse, each naming why.
- [ ] `ci: []` has one documented meaning and every refusal for missing CI names the fix; `braid check` warns on it
  Proof: tests for the chosen meaning and the warning; the refusal text in a test.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
