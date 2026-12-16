---
id: '0162/F'
title: "Skills: braid and braid-pm follow the states"
status: To Do
labels: ["kind:task", "tier:L"]
dependencies: ['0162/A', '0162/B', '0162/C']
order: 60
---

## Goal

The braid and braid-pm skills follow the new states (braid 0162): stored statuses in the new words; a coordinator sets an approved braid `Planned` and leaves it there until it is queued and started; a coordinator that waits mid-way uses `braid wait <n> --for pm | --for <braid> | --until <time>` (the badge), and waits for the braid branch's CI with `braid ci <n>`; holds are `braid hold` / `braid release`; the PM's auto-advance takes only from the plan file's queue, in order (`braid queue --take`), at once when a slot is free and usage allows; plan rows use `backlog · planned · queued · running · held · done · dropped`; digests count the new states. **The user merges this strand's PR** (AGENTS.md), not the coordinator under the preset.

Expected size: about 200 lines in 8 files.

## Start here

- `braids/0162-…/brief.md`; the reports of 0162/A to C: the commands as built.
- `.agents/skills/braid/SKILL.md` ("Plan" steps 7 and 8, "Launched by a PM", "Autonomy") and `references/workflow.md`, `assets/brief.md`, `references/autonomy.md`.
- `.agents/skills/braid-pm/SKILL.md` ("Ready braids, up to the limit", the digest, holds) and `references/plan-format.md`, `assets/plan.md`.

## Change

- braid skill: the status words; after approval the braid is `Planned` (no `Working` commit until it starts); the mid-way wait is `braid wait --for/--until` and the CI wait `braid ci`; holds are `braid hold` / `release`; the six lanes in the workflow.
- braid-pm skill: the queue lives in the plan file; the auto-advance takes with `braid queue --take` only; a queued braid with a free slot starts at once; unqueue, backlog and drop; plan row states and the digest's counts.

## Already decided

- Only the user asks for and merges skill changes (AGENTS.md); the PR is handed over to the user through the PM.

## Out of scope

- Code; other skills.

## Plan

1. braid skill (`SKILL.md`, `references/workflow.md`, `assets/brief.md`, `references/autonomy.md`, `references/resuming.md`): the five stored words and the six lanes; a status changes only through `braid edit --status` (or `braid backlog`/`braid drop`); after the planning merge the braid stays Planned and becomes Working (`braid edit <n> --status Working`) in the commit that starts it; under a PM it waits Planned for the PM's start; `braid wait --for pm|<braid>|--until` for the mid-way waits, `braid ci` for the braid-branch CI; `braid hold` / `braid release` with public words.
2. braid-pm skill (`SKILL.md`, `references/plan-format.md`, `assets/plan.md`): rows in the new words (a sketch with no braid is `backlog`); `queue:` in the plan format and template; pull `pm/<slug>` before each plan edit; queueing, unqueueing, backlog and drop are the user's moves the PM runs on their word; planning coordinators take no slot; the auto-advance takes only with `braid queue --take --programme <slug>`, at once when a slot is free and `braid limits` allows, a held head skipped by reordering; the start message to the taken braid's coordinator; `braid wait --for pm` replaces the queued go; digest counts done, running, queued, held; holds through `braid hold` / `release`.
3. Check: the Completion box's `rg`, `braid check --plan` on the template with a `queue:`, the gate's docs part (skills are checked by the docs gate's link check), report.

## Completion

- [x] The braid skill uses the new status words, leaves an approved braid Planned until it starts, names `braid wait --for/--until` for the mid-way wait, `braid ci` for the CI wait and `braid hold` / `release` for holds
  Proof: the diff of `.agents/skills/braid/`; `rg -n "To Do|In Progress|braid queue <|braid wait <number> --timeout|--to self --done-when" .agents/skills` finds no old use left.
- [x] The braid-pm skill's auto-advance takes only from the queue, in order, at once when a slot is free and usage allows; plan rows and the digest use the new states
  Proof: the diff of `.agents/skills/braid-pm/`; `braid check --plan` passes on the template plan with a `queue:`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
