---
id: '0192/A'
title: "The skills run gates under a slot and stop only their own processes"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: []
order: 10
---

## Goal

Every worker's gate runs through `braid gate`, and every braid agent stops only processes it started. The code is on the braid branch and goes into `main` with the early PR #685; this strand is the skill text and the doc lines that depend on it.

Expected size: one or two changed lines in each of 5 skill files, 4 docs.

## Start here

- The braid's brief (`braid view 0192`): the reasons, the words to use (gate slot, never a bare slot) and the load rules.
- `.agents/skills/braid-worker/SKILL.md`, "Work": "Wait once for a long command" and the line that starts "Run focused tests while you work".
- The pointers to that section: `.agents/skills/braid/SKILL.md` ("Launch a subagent", step 4), `.agents/skills/braid-reviewer/SKILL.md` ("Command output, waiting and command sequences follow"), `.agents/skills/braid-researcher/SKILL.md` (item 11), `.agents/skills/braid-pm/SKILL.md` ("Wait").

## Change

- `.agents/skills/braid-worker/SKILL.md`: the worker runs the gate, and any other full test suite or build, through `braid gate`; exit 75 means no slot yet, not a hung gate: run it again. And the kill rule, in about these words: "Stop only a process you started, by its id, never by name, pattern or path."
- The four pointers above also name stopping processes, so coordinators, reviewers, researchers and the PM follow the same rule without a copy of it.
- Docs that say the skills don't call `braid gate` yet: `docs/getting-started.md` ("run by hand"), `docs/roadmap.md` ("Not built: the skills running the gate"), `docs/decisions.md` (D-gate-slots) and its history.
- Shared: the five skills, installed for every project on the machine.

## Already decided

- Starts only when 0093/A (Skills, tree and test keep personal data out) is in `main` and `main` is merged into the braid branch: it edits three of the same skills.
- The user asked for these skill edits (silly-river-5s8y) and for the whole programme: "don't overblow skills, try to see how to make easier". One line per rule.
- `BRAID.md`, `AGENTS.md` and `CLAUDE.md` stay as they are.

## Out of scope

- `src/`, and any other change to the skills' text beyond what keeps them from getting longer.

## Failure modes

- A worker reads exit 75 as a hung or failed gate and stops: the text says to run it again.
- The skills reach a machine whose installed `braid` has no `braid gate --`: the install script installs both together; the report says so.

## Completion

- [x] The braid-worker skill sends the gate through `braid gate` and says what exit 75 means, and holds the kill rule in one line; the braid, braid-reviewer, braid-researcher and braid-pm skills point to it
  Proof: the diff; the search `rg -n "by its id" .agents/skills` finds the rule once, in braid-worker.
- [x] No skill file gets longer
  Proof: `wc -w` of each changed skill file on the base and on the PR's head, in report.md; no count is higher.
- [x] A worker following the new text in this repository runs its gate under a slot
  Proof: this story's own gate is run as the new text says, with the built CLI (`node dist/cli.js gate -- npm run verify -- -Tests <files>`) and a temporary home; its command, exit code and test counts are in report.md. (Found at planning: Node.js started through a version manager's shim fails under a temporary home; call it by its real path.)
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. braid-worker, "Work": one line for running gates under a gate slot (with exit 75 and the extra wait), one for stopping only your own processes; words saved from repeats in the same file.
2. The pointers in braid, braid-reviewer, braid-researcher and braid-pm name gate slots and stopping processes.
3. Docs: `docs/getting-started.md`, `docs/roadmap.md`, `docs/decisions.md` (D-gate-slots, D0192.1) and its history.
4. The gate as the new text says, through the built CLI with a temporary home: the tests that read the skills or the docs, plus the gate's own.
