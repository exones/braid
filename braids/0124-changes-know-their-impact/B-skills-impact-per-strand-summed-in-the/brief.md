---
id: '0124/B'
title: "Skills: impact per strand, summed in the braid's boxes"
status: To Do
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: []
order: 20
---

## Goal

The braid skills make every strand and story name its impact by area, make shared and data changes look before they leap, and make the braid add the impacts up into its Completion boxes, which shape its closing strands: rules 1 to 7 of the braid's goal, written into the skills where each role reads them, reusing the report's existing `## Impact` section and the Completion boxes. Coordinators, workers, reviewers and PMs of every project that installs the skills follow them from their next skill read.

Expected size: about 60 to 120 changed lines in 6 to 8 skill files; the skills grow by no more than about 400 words in all (replaced text counts against it).

## Start here

- The braid's goal (rules 1 to 7) and its "Already decided" in `braids/0124-changes-know-their-impact/brief.md`.
- `.agents/skills/braid-worker/SKILL.md`: the **Impact** bullet (Work) and step 0's `## Impact` in the report.
- `.agents/skills/braid-reviewer/SKILL.md`: the depth check against the report's `## Impact`.
- `.agents/skills/braid/assets/brief.md`: the report template's `## Impact` and the report Completion box.
- `.agents/skills/braid/SKILL.md`: "Plan" steps 4 to 7 (shape, briefs, the plan shown to the user), "Accept and hand over" step 4 (capture), "After the merge" steps 3 to 6, "Finish" step 2.
- `.agents/skills/braid/references/stop-cases.md` (`scope`), `references/autonomy.md` ("Deciding").
- `.agents/skills/braid-pm/SKILL.md`: the `PM-run` line it writes into each braid (scope: "any change to the goal or the Completion boxes") and how it answers a coordinator.
- The hand trial's briefs in the PM's message, if the coordinator forwards it: what it caught and what was noise.

## Change

- **Report (template, braid-worker):** `## Impact` names each affected area with what exactly (`- docs: the new --x flag and the changed default of y`), a shared piece with its users outside the item; or the single line `no impact outside its own code`. Never a list of "no"s. The areas are the project's (`## Impact areas` in its `AGENTS.md`), else the default list: affected components, data, install, upgrade, docs, client communication.
- **Shared changes (braid-worker, braid-reviewer):** a change to something others use (stored data, a file format, a contract, a command or script others call) gets a search for every other reader and writer, listed under `## Impact` with the search and its hits; the reviewer repeats the search independently, and a reader or writer it finds that the report misses is a blocking finding. The coordinator names the shared piece in the review focus.
- **Data changes (braid-worker, braid coordinator):** code that writes, updates or migrates data, or changes a data format: first a report-only analysis of every way it could damage data, then tests on a test database proving nothing reachable changes and that a dry run equals the real run; a run on real data only with the user's go (`data` stays the user's).
- **Planning (braid):** the plan shown for approval has an "Impact estimate" section, per strand the areas it is expected to affect, and the estimate decides the closing strands (docs, install, upgrade, a client notice) and the braid's impact boxes. No new brief section.
- **After each merge (braid):** the strand's new impacts become Completion boxes of the braid or extend a closing strand's brief (one that hasn't started), logged as `Decided:` with why; the closing strands work from those boxes. Routine: not a scope change, no question to the user; in a PM-run braid the coordinator tells the PM, which decides. Data, security and outward items (client communication) still go to the user under their stop cases.
- **The total (braid-reviewer, braid Finish):** on the final PR or a story's PR the reviewer checks that every impact named in the reports and boxes is handled in the braid or listed as a follow-up with an owner (a leftover or a braid); a missing one is blocking.
- **Stop cases and the PM's line:** `scope` says an impact box is not a scope change; braid-pm's `PM-run` line keeps "any change to the goal or the Completion boxes" but excepts impact boxes, which the PM decides without the user.
- Shared: the braid skills, installed into every project that uses braid (`scripts/Install-Skills.ps1`); running coordinators, workers, reviewers and PMs read them.

## Already decided

- Everything under the braid's "Already decided": the user's rules, the report's existing `## Impact` as the entity, `## Impact areas` in `AGENTS.md` as the project's list with the default list as fallback, the plan's estimate in the plan request rather than the brief.
- 0124/A makes `braid check` report a report without `## Impact`; this strand's text may name that, and need not repeat it elsewhere.
- The programme's rule on skill size: replace and merge text rather than add; every rule is stated once, in the skill of the role that applies it, others point to it.

## Out of scope

- `src/` (0124/A); the autonomy presets' text in `src/braids/presets.ts`.
- `AGENTS.md`, the docs page and the other docs (0124/C).
- braid-researcher and braid-experimenter, unless a spike's report needs one line on its impact.

## Plan

Each rule stated once, in the role that applies it; others point to it.

- Rules 1 and 7 (report form, areas): braid-worker Deliver step 0 rewrites its `## Impact` clause; the template's `## Impact` line shows the form and points there.
- Rules 2 and 3 (shared search, data care): braid-worker's **Impact** bullet becomes "Shared and data changes"; braid-reviewer's depth paragraph repeats the search independently, with a missed reader or writer added to the blocking bar.
- Rule 4 (estimate, boxes, closing strands): braid "Plan" step 5 gets an "Impact estimate" bullet (and the docs strand works from the boxes), step 6's plan request lists it; "After the merge" gets an impacts step; the review focus names the shared piece ("Accept and hand over" step 1); "Finish" step 2's report sums the impacts.
- Rule 5 (routine): stated in that impacts step; stop-cases' `scope` row excepts impact boxes; braid-pm's `PM-run` line excepts them and "Answering coordinators" lists them as cheap to reverse.
- Rule 6 (total): braid-reviewer, a final PR or story PR check, blocking when missing.
- Proof of box 2: two fresh Sonnet subagents per skill version (branch, main) for worker and reviewer, prompts and answers in `run/`.
- Words: baseline 18365 in the six files; the budget is +400.

## Completion

- [x] Each of the goal's rules 1 to 7 is in the skill of the role that applies it, each stated once
  Proof: report.md maps each rule to the file and section that carries it (one line each), with the diff.
- [x] A worker or reviewer reading only its own skill knows what to write under `## Impact`, when to search for readers and writers and how to show it, and what a data change needs before real data
  Proof: one fresh subagent per role (worker, reviewer), given only that role's installed skill text from the branch and a short made-up shared-format change, writes the impact and the search it would run; their answers and the prompt in the item's `run/` folder; known bad case: the same subagent given main's skill writes no impact by area, no listed search with its hits, and no data-change steps.
- [x] The skills grow by no more than about 400 words in all
  Proof: `wc -w` of every changed skill file before and after, in report.md's Verified section.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (the docs strand 0124/C does the full pass).
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
