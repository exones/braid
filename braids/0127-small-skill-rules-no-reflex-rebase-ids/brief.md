---
id: '0127'
title: "Small skill rules: no reflex rebase, ids with names, PM warns about an unplanned queue"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Three short rules in the skills, each one or two lines, decided by the user on 2026-12-04 after reviewing suggestions from another programme's day of work:

1. **No rebase or merge of main into a PR just to bring it up to date before merging.** The gate and CI check the PR head; main's CI checks the combination after the merge. Update a PR only on a conflict, a check that needs the newer base, or a real dependency on something new in main.
2. **Every id gets its short name, every time, also in chat.** A braid, strand, request or PR id is followed by its short title; a strand letter always comes with its braid number ("0037/K", never a bare "K", since letters repeat across braids).
3. **The PM warns about an unplanned queue.** When the next few ready items in the PM's queue are only outlines or plan rows with no approved plan, the PM tells the user in its digest or in chat, so planning happens before the slot frees.

Expected size: tier S, about 10 to 25 changed lines in 4 to 6 files (three skills, `docs/decisions.md`, `docs/decisions-history.md`). If a rule needs a new section or more than two lines in one place, stop and tell the coordinator.

## Cause

- Rule 1: a PM's reflex "rebase, then gate" would have moved two PR heads and cost two full CI rounds. A project rule "run the gate from a current main checkout" had been misread as "the PR must be current". Nothing in the skills says a PR needn't be current to merge.
- Rule 2: the user confused two braids from bare numbers and bare letters in chat. The braid skill asks for the braid's number and title in some places (a plan opens with them) but not as a general rule for every id in every message.
- Rule 3: a PM's queue ran into rows that were only outlines; the next slot freed with nothing approved to start, and the user heard of it only then.

## Start here

- `.agents/skills/braid/SKILL.md`: "Merge on request" and "Accept and hand over" (merging) for rule 1; "Talking to the user" for rule 2.
- `.agents/skills/braid-pm/SKILL.md`: "Running" and "Checking the result live" (merges, live checks) for rule 1; "Titles" and "The digest" for rule 2; "Running" or "The digest" for rule 3.
- `.agents/skills/braid-worker/SKILL.md`: only if its report or final message wording names ids (rule 2); otherwise leave it untouched. Braid 0104 (Fast fixes and bounded threads) edits this skill on its braid branch: keep any change here to one line.
- `docs/decisions.md` (the Numbering paragraph at the top) and `docs/decisions-history.md` (decision log).

## Change

1. Rule 1 in the braid skill (where the coordinator merges) and in braid-pm (merges and live checks): one or two lines each.
2. Rule 2 in the braid skill's "Talking to the user", in braid-pm (where it talks to the user or names braids), and in braid-worker only if it names ids in its report or final message: one line each.
3. Rule 3 in braid-pm, "Running" or "The digest": one or two lines.
4. `D0127.1` (rule 1), `D0127.2` (rule 2), `D0127.3` (rule 3) in `docs/decisions.md` per its Numbering paragraph, each with the reason from "Cause", and their dated lines in `docs/decisions-history.md`'s decision log. If an existing decision conflicts (for example one about running the gate on a current main), keep it and say in the new row how they fit.

Skill text describes behaviour, short and plain: no repository-only paths (`docs/`, `src/`, `scripts/`, `test/`, `../../`) and no decision ids in skill files; the docs gate checks this. Change or add lines, don't add sections.

## Already decided

- The three rules and their wording intent above (the user, 2026-12-04). Keep them descriptive; no new mechanism or CLI change.
- This PR changes skills at the user's request; the user merges it. One PR into `main`.
- Tests to run: the test picker's suggestion plus your judgment; here the docs gate (and its Pester suite if the picker or your change reaches it) and `braid check`. Never the full suite locally; CI runs it.
- Nothing personal in any commit (no user, machine or private project names, no local paths).

## Out of scope

- Any CLI, board or CI change.
- Rewording other parts of the skills.
- #456 (Worker pre-PR self-check) is postponed: don't touch it.

## Completion

- [x] Rule 1 (no reflex rebase or merge of main before merging) is in the braid skill where the coordinator merges and in braid-pm where it merges or checks live
  Proof: the lines quoted in report.md with their sections; the docs gate passes.
- [x] Rule 2 (every id with its short name, strand letters with their braid number) is in the braid skill's "Talking to the user" and in braid-pm, and in braid-worker if it names ids
  Proof: the lines quoted in report.md with their sections (or, for braid-worker, why it needed none); the docs gate passes.
- [x] Rule 3 (the PM warns about an unplanned queue) is in braid-pm
  Proof: the line quoted in report.md with its section.
- [x] The decisions record has D0127.1 to D0127.3 with their reasons and dated history lines
  Proof: `braid check` and the docs gate pass; the rows named in report.md.
