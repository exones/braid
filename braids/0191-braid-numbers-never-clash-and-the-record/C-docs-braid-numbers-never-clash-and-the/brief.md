---
id: '0191/C'
title: "Docs: Braid numbers never clash, and the record branch is braid-records"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0191/A', '0191/B']
order: 30
---

## Goal

After 0191/A and 0191/B, the docs, the skills and `AGENTS.md` read as a whole again: they name `braid-records`, and say what a reserved number promises.

Expected size: about 60 lines in 12 files, mostly one word each.

## Start here

- The reports of 0191/A and 0191/B, then their diffs.
- `git grep -n braid-requests -- ':!braids' ':!epics'`.

## Change

- The skills that name the branch (`.agents/skills/braid/SKILL.md`, its `references/autonomy.md` and `references/workflow.md`, `.agents/skills/braid-pm/SKILL.md`) and `AGENTS.md`: the new name only. No new rule and no longer text; if `braid new` makes a sentence about picking numbers unneeded, remove it.
- The public and internal docs in BRAID.md `docs`, read as a whole: README, getting started (the move, and what to do on a second machine), cli, board, braids-format, development, roadmap status, npm-distribution, `docs/agents-md.md`.
- `docs/braids-format.md`, "Numbers and their reservation": how to renumber one side of a clash that already exists. braid has no command for it. Cover the folder, the ids in its briefs, its branches, links from other braids, and its open requests and lifecycle events; the record is written only by braid commands, so say which of them to use and what stays under the old number.
- `docs/decisions.md`: how numbers are reserved and what offline can't promise; how the branch moved, why it is a merge and not a copy or a mirror, and that the old branch waits for the user's word. Existing decisions keep the old name where they tell what was decided then.

## Already decided

- The edits to the skills and `AGENTS.md` (the new name only) reach `main` only with the braid's final PR, which the user merges.
- 0191/B already renamed the branch in the docs, the help text and the code, and wrote D0191.2; its report lists each file. `main` at 7153ab87 is merged in since, so new sentences from it may still be missing from that list.
- No local tests, gates or builds (the PM, 2026-12-24): CI proves, and `braid accept` checks it, so there is no box for it. The renumbering steps are followed with the installed `braid` in scratch clones with a local bare `origin`; it still writes `braid-requests`, which changes nothing in the steps (say so in report.md).
- This repository's real record branch stays where it is until the PM has checked the move live: never run this branch's `dist/cli.js` in a checkout of this repository, and never push a `braid-records` branch to its origin.

## Out of scope

- Shortening or restructuring the skills (0092, 0139); code changes, except a wrong help text.

## Completion

- [ ] No doc, skill or instruction file tells anyone to use `braid-requests`; what remains is history or the text about the move
  Proof: the output of the search above in report.md, each remaining hit with its reason.
- [ ] The docs say how to renumber one of two braids that already share a number, its requests included
  Proof: the written steps followed once in scratch clones with two clashing plans, one with an open request; `braid check` is OK afterwards and each request shows under the right braid.
- [ ] The skills are no longer than before
  Proof: line and word counts of the changed skill files before and after, in report.md.
- [ ] The docs from BRAID.md `docs` were read as a whole and are true for what 0191/A and 0191/B built, and `docs/decisions.md` holds both decisions
  Proof: report.md lists each doc checked as updated or unchanged; each statement about the move is checked against 0191/B's tests or a run in scratch clones.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Skills and `AGENTS.md`: the new branch name, nothing else.
2. Work out the renumbering steps in scratch clones with the installed `braid` (`run/renumber.mjs`), then write them into `docs/braids-format.md`.
3. Read the docs of BRAID.md `docs`; fix what 0191/A and 0191/B made untrue; complete D0191.1 and D0191.2.
4. Draft PR early, since it is also the first CI run of the merge of `main`; report.md; PR ready.
