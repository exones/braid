---
id: '0104/F'
title: "Docs: Fast fixes and bounded threads"
status: In Progress
labels: ["kind:task", "tier:L"]
dependencies: ['0104/A', '0104/B', '0104/C', '0104/D', '0104/E']
order: 60
---

## Goal

The project's docs describe braid as it is after this braid: the fast lane, `braid pr wait`, the size valve and the item times, as a whole, not strand by strand.

Expected size: about 100 lines in 6 files.

## Start here

- The braid's log and the reports of 0104/A to E, from the first strand.
- The docs listed under `docs` in `BRAID.md`: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI's help text, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

## Change

- Read everything the braid changed, from its first strand, and bring those docs up to date as a whole: overview and README (what the fast lane is, in a line or two), getting started, the roadmap's status, the decisions record (one entry each where missing: the blocking wait, the fast lane, the size valve), the CLI help.
- List in `report.md` each doc checked as updated or unchanged.
- Make the context reset at a strand or wave border conditional: only when the coordinator's context is above `limits.border-reset-context` (a new `limits:` key read where the others are, default 140000 tokens). In `.agents/skills/braid/references/handoff.md` (its intro line and the first row of its table), `.agents/skills/braid/SKILL.md` ("After the merge" step 7) and `braid-pm` where it names the border, say how the agent reads its own context size. Between borders the size valve (its size or cache trigger) is the backstop, plus the time rule and a known long wait. Bring the docs in line: `docs/decisions.md` (a new entry that changes D0106.1 and D0116.1, the former wording moved to `docs/decisions-history.md` as that file does), `docs/getting-started.md`'s `pm` and `limits` lines, and `docs/board.md` and `docs/cli.md` where the `limits` keys are listed.
- Set the size valve's cache trigger for braid itself: `handoff-context: 190000` under `limits:` in `BRAID.md`. The code default stays 300000 unless there is a reason to change it (report.md says which).
- Draft for the final report the proposed lines for `BRAID.md` (`limits.thread-items`, `limits.handoff-idle`, possibly `models.fix`) and `AGENTS.md`, if any.

## Already decided

- No edits to `AGENTS.md` or `CLAUDE.md`, and in `BRAID.md` only the `limits.handoff-context: 190000` line (asked by the user via the PM, 2026-12-04: T3 now compacts idle Claude threads over 200k just before the prompt cache expires, so braid's clean hand-off must come first). The skills change only for the strand-border reset below.
- The strand-border reset stays, but only above a context threshold: `limits.border-reset-context`, default 140000 tokens (a fresh session already starts near 70k, so 100k was too low). Between borders the size valve (handoff-context 190k, idle 45 minutes) is the backstop and T3's compaction at 200k the last net. Decided by the user via the PM on 2026-12-04, replacing the earlier "drop the border reset". That is why this strand edits the skills and code and is tier L.

## Out of scope

- New behaviour; anything found missing becomes a leftover.

## Plan

1. Code: `limits.border-reset-context` in `src/braids/limits.ts` (default 140000, whole tokens, 1000 or more) with a test in `test/limits.test.ts`; `BRAID.md` gets `limits.handoff-context: 190000`.
2. Skills: the hand-off reference's intro and first row, the braid skill's "After the merge" step 7 and the `BRAID.md` asset's `pm` line say the border reset is conditional and how the size is read (`braid usage`).
3. Docs: decisions (D0104.6; D0106.1 and D0116.1 reworded, former wording and log lines in the history; D131's `ci` and start grace), getting started, cli.md (limits block, `pr wait` row), board.md, the CLI help, README (fast lane, item times), roadmap (0104 built).
4. Gate with an explicit set, then report and PR.

## Completion

- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc in `docs` checked as updated or unchanged.
- [x] A strand or wave border resets the context only above `limits.border-reset-context` (default 140000): the key is read with the other limits, the hand-off reference, the braid skill, the braid-pm skill and the docs say the rule and how the agent reads its context size
  Proof: a `test/limits.test.ts` test reads the key's default and a `BRAID.md` override and refuses a bad value; the reference's rule and how the size is read (a `Found:` log entry on `braid usage`); `rg -n -i "strand border|wave border|another strand is left" .agents/skills docs` finds no unconditional border reset (only decisions-history and the dated record), output in report.md's Verified section.
- [x] braid's own `BRAID.md` sets `limits.handoff-context: 190000`, and braid reads it
  Proof: the `BRAID.md` line, and `readLimits` on this repository's root returning 190000 (a command and its output in report.md's Verified section).
- [x] The proposed `BRAID.md` and `AGENTS.md` lines are written for the final report
  Proof: a `Proposed:` section in report.md with the exact lines.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.
