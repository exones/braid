---
id: '0173'
title: "Programme autonomy, switched from the board"
status: Working
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0170', '0174']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, plan row P75. A programme's autonomy becomes a setting the user changes at a given time from the board (phone too) or one CLI call: "now I'm out for two days, work autonomously", "now I'm here, go steady". After this braid a user can, on the programme card, switch the programme to e.g. `free` until Friday 18:00, then `steady`, and see the PM act on it: under `free` the PM merges stories and final PRs into `main` after its live check and green CI; under `steady` or `careful` `main` stays the user's merge.

Two layers, kept apart: a braid's own preset (its brief, else `BRAID.md`'s default, `steady` here) says what its coordinator decides itself versus asks the PM; the programme's preset says what the PM decides itself versus brings to the user. The programme setting never overrides a braid's preset.

Expected size: about 1,200 lines in 20 files over three work strands and a docs strand; the skills come out no longer.

## Already decided

- The user, 2026-12-17 (soft-lantern-dsag, answer A with point 2 changed), binding:
  1. Where: `autonomy:` in the plan file's front matter (`pm/<slug>.md` on `pm/<slug>`; any preset name), with an optional until-time and then-preset; written by one CLI call (`braid programme autonomy <slug> <preset> [--until <time>] [--then <preset>]`) and a board control on the programme card; each change logged in the plan and told to the programme's PM by the board.
  2. "For the braid on setting it's another story I guess because braid can have its own autonomy by default it's steady and it asks PM when the braid is run under PM." The programme setting doesn't override a braid's preset.
  3. Merges into `main`: while the programme's preset has `merge: all` (`free`), it counts as the user's recorded, time-bound request for the PM to merge stories and final PRs into `main` after a passed live check and green CI; under `steady` or `careful` `main` stays the user's merge. The `AGENTS.md` wording that says so is a change the user asks for here; the user merges that PR.
  4. Planned now; the PM queues it at the user's word, after 0170 (Inbox sweep).
- The user, 2026-12-17 (curly-helmet-fb2n, A: the plan approved with the three questions as recommended), binding:
  1. The value is one line: `autonomy: free until <time> then steady`.
  2. `ci: []` means the PR's reported checks (as `braid pr wait` reads no names); every refusal for missing CI names the fix, and `braid check` warns on it.
  3. New PM-run braids run on the project default (`steady` here) with the short PM-run line (the PM's thread; a merge into `main` on the PM's go).
- Programme rule (the user, 2026-11-22): "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests". So: no new state file (the plan's front matter carries it), one CLI call that records and checks, skills no longer.
- The switch at the until-time is computed when read: past `until`, the effective preset is `then` (or the project default when `then` is absent). Nothing rewrites the plan at that time; the running board only tells the PM once it passed.
- A programme with no `autonomy:` key runs on the project default (`BRAID.md` `autonomy`, else `careful`), as a braid does.
- The board tells the programme's PM of every change and of a passed until-time; the PM passes on to coordinators what concerns them (a handover now mergeable by the PM, or no longer). The board messages no coordinator for it.
- A merge into `main` under the programme's `free` is a merge on the user's recorded request, checked by one call: `braid accept <id> --head <sha> --review <link> --merge --programme`, refused unless the braid is a row of a running programme whose effective preset, read from `origin/pm/<slug>` at that moment, has `merge: all`; the acceptance records the programme, its preset and its until-time. The braid's own `--preset` merge is unchanged.
- The PM stops setting `--autonomy free` on braids it launches; braids already running keep their brief's preset. The `PM-run` exception line keeps only what no preset says (the PM's thread; a merge into `main` on the PM's go).
- Related to 0174 (Done is Done, on `plan/done-is-done`): it also reads plan rows (`braid check --plan`); whichever merges into `main` second merges `main` first.
- Related to 0170 (Inbox sweep, on `braid/0170-inbox-sweep-close-route-and-fix-the-open`): 0170/D changes the board's lanes (`web/src/Lanes.tsx`, `web/src/App.tsx`), as 0173/B does. 0170 merges first; 0173 merges `main` into its braid branch before 0173/B starts and before its final PR.
- Inbox inputs from the PM (0170/A's triage): 2026-12-16-kdaw and 2026-12-12-1atj (`ci: []` refuses every preset merge) are taken into 0173/A, since `--programme` merges need the same CI evidence. 2026-11-26-1m84 (a story's or final PR's brief can set its own preset) is left out: for PM-run merges into `main` 0173/A's `--programme` reads the programme from `pm/<slug>`, outside the PR, but braids outside programmes keep the gap; it needs its own home. 2026-12-12-ncxm (accepting a red check the PM or user waived) is left out: it waives merge condition 4, a separate decision.

## Out of scope

- Per-programme say settings (P9, not planned): it builds on this later.
- Changing a braid's own preset from the board.
- Recording a braid's approved preset outside its PR (2026-11-26-1m84) and accepted red checks (2026-12-12-ncxm).

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] A user switches a programme to `free` until a time, then `steady`, from the programme card on desktop and phone, or with one CLI call, and the plan file on `pm/<slug>` shows it with a change-log line
  Proof: 0173/B's live run on a test programme (screenshots desktop and phone), and `git show origin/pm/<slug>` after a CLI and a board change.
- [x] Past the until-time the effective preset is the then-preset everywhere it is read (`braid programme autonomy`, the card, `braid autonomy` of a PM-run braid, `accept --programme`), and the running board tells the PM once
  Proof: 0173/A's tests with a fixed clock; 0173/B's test of the board's message with an until-time just passed.
- [x] `braid accept --merge --programme` merges into `main` only while the programme's effective preset has `merge: all`, and refuses under `steady` and `careful`, naming the preset
  Proof: 0173/A's tests: free merges; steady, careful, a past until with `then: steady`, and a braid in no programme refuse.
- [x] The braid-pm and braid skills and `AGENTS.md` say who merges into `main` by the programme's preset, with no longer text than today
  Proof: 0173/C's diff; `wc -w` of the two skills before and after in its report.
- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0173/D's report.md lists each doc checked as updated or unchanged.
