---
id: '0104/B'
title: "Fast lane: launch a fix coordinator, cap and board"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: []
order: 20
---

## Goal

A PM starts a fast-lane fix in one command: `braid launch <id> --role fix --thread <PM thread id>` prints the `delegate_task` input for a **fix coordinator** subagent (model, title, skill reference), refuses a fourth fast-lane fix in flight under the same PM, and records the child so the board shows the item with its fix coordinator like any coordinated braid.

Expected size: about 300 lines in 6 files.

## Start here

- `src/commands/launch.ts`: `ROLES`, the model lookup (`roleLines`), the title, `--child` recording (`recordChild`), and the limits check at launch.
- `src/braids/title.ts` and `src/braids/roles.ts`: thread titles and roles.
- `src/board/t3-mcp.ts` (around `readThread`, which skips `relationshipToParent: "subagent"` threads) and `src/board/model.ts` (a braid's coordinator thread; docs/board.md "Agents of an item"): how a braid's coordinator is found today.
- `.agents/skills/braid-pm/SKILL.md`: how the PM launches coordinators today (read only; skill text is 0104/E).

## Change

- `braid launch <id> --role fix`: role key `fix`; isolation shared (the fix coordinator holds no branch, its worker does); title `🧠 <repo> <id> coordinator: <title>`; skill `braid`, with the fix-coordinator reference `.agents/skills/braid/references/fast-lane.md` named in its `task` (the reference itself is written in 0104/E). Model: `models.fix` if `BRAID.md` has one, else `models.coordinator`.
- Only for a story braid labelled `fast` and tier S; refused otherwise with the reason. `--thread` (the PM's) is required.
- The cap: refused with exit 1, naming the three, while 3 fast-lane items launched under the same `--thread` are not Done (read from what `braid launch` records and the items' status).
- `--child` for role `fix` records the fix coordinator, and the board shows it as the braid's coordinator (running or idle) though it is a subagent; its own worker and reviewer children, recorded with `braid launch --child` as usual, show under the item.
- Tests: launch output for `fix`; the refusals (not `fast`, not tier S, no `--thread`, a fourth in flight); the board model showing a subagent fix coordinator.
- `docs/cli.md` (`braid launch` row) and `docs/board.md` ("Agents of an item").
- Shared: `braid launch` (src/commands/launch.ts) and the launch records, used by every coordinator's worker, reviewer and researcher launches; the board's agent model (src/board/), used by every braid's card.

## Already decided

- The fast lane is a story braid, tier S, label `fast`, one PR into `main` holding the brief, a short report and a surprises-only log; the user merges it (AGENTS.md).
- The cap is 3 per PM thread (the spec). The `fast` label is how code tells a fast-lane item; no new front-matter field.
- No `BRAID.md` edit: `models.fix` is read only if present, and the final report proposes it.

## Out of scope

- The fix coordinator's instructions and the PM skill (0104/E).
- Any merge by the fix coordinator or the board.

## Completion

- [x] `braid launch <id> --role fix --thread <pm>` prints a fix coordinator launch on the coordinator model with a coordinator title, and refuses an item that isn't a tier S `fast` story, or has no `--thread`
  Proof: new launch tests for the output and each refusal; each fails if its refusal is removed.
- [x] A fourth fast-lane fix in flight under the same PM is refused, naming the three
  Proof: a test with three recorded, not-Done fast-lane items under one PM thread and a fourth launch refused; a fourth under another PM thread is allowed.
- [x] The board shows a fast-lane item with its fix coordinator (a subagent) as its coordinator, and its worker under it
  Proof: a board model test with a fake T3 snapshot holding a subagent fix coordinator and its worker child.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Add `fix` to `ROLES` in `braid launch` (coordinator model or `models.fix`, shared, coordinator title) with the fast-lane refusals and the cap of three, counted from `--child` records that now keep the PM thread (`pm` on the record). The board reads a recorded `fix` child in `snapshotOf` as the item's running or idle coordinator, not as an agent. Tests, `docs/cli.md`, `docs/board.md`, `src/cli.ts` help.
