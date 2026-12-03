---
id: '0117'
title: "Worker pre-PR self-check"
status: To Do
labels: ["kind:story", "tier:S", "fast"]
dependencies: []
delivery: epic
---

## Goal

Workers catch most blocking review findings themselves, before the PR: one short pre-PR self-check in the braid-worker skill, run before opening or updating the PR. The user, 2026-12-03, approved this for all projects. Every worker in every project that runs braid reads this skill, so it must stay short: the checklist replaces the scattered lines that cover parts of it, and the skill ends up no longer than today (2804 words, `wc -w` on `main` at 6486d02b), ideally shorter.

Expected size: about 40 to 90 changed lines in 4 to 6 files, all skills and docs.

## Cause

An analysis of 169 blocking review findings across 80 recent PRs, in braid and in another project using braid, found these kinds most often:

| Kind | Share |
| --- | --- |
| A claim in the report, PR or page not supported by its source | 37% |
| A doc, skill, help or decision text left untrue or inconsistent | 14% |
| A code bug | 13% |
| A Completion box not met, or ticked without proof | 9% |
| A failure path wrong or untested | 7% |
| Contradicts an earlier decision | 5% |

PRs average about one blocking round of about 45 minutes; one research braid needed 21 rounds across 8 strands. About two-thirds of the findings are catchable by the worker before the PR. The worker skill already asks for parts of this (evidence, proof lines, docs, impact, the gate), but in separate places of "Work" and "Deliver", and nothing makes the worker run them as one pass right before the PR.

## Start here

- `.agents/skills/braid-worker/SKILL.md`: "Work" (**Evidence** and its sub-bullets, **Docs stay true**, **Impact**, the gate line "Run focused tests… Before opening the PR, run the `gate`…") and "Deliver" step 0 and the follow-ups paragraph (each round's push).
- `.agents/skills/braid-reviewer/SKILL.md`: "Blind first" and the depth paragraph.
- `.agents/skills/braid-pm/SKILL.md` line ~115 and `.agents/skills/braid/assets/brief.md` (the Completion and report sections): they point to or repeat the worker's evidence rule.
- `docs/decisions.md`: the Numbering paragraph at the top, and D0112.1 / D0113.1 as recent examples; `docs/decisions-history.md`, the decision log.

## Change

1. In `.agents/skills/braid-worker/SKILL.md`, add one **Pre-PR self-check** (one heading or bold lead, seven numbered lines), run before opening the PR and before each follow-up push:
   1. **Re-open every source you cite:** each factual sentence in report.md, the PR body or page copy matches its file:line, URL, log or output. Search once for evidence against it. Mark anything not checked as `assumed:`.
   2. **Search for every changed term** (old wording, renamed names) across docs, skills, CLI help, README and decisions, fix every hit, and check that tables still render.
   3. **Prove each Completion box** with the line, test or command output that shows it. Untick any you can't prove.
   4. **List the failure inputs** (error, unavailable, empty, retry, partial write) for each new path, and test each one; the test fails on the old code.
   5. **Check every caller and older version** of anything you changed: apply renames at all call sites, and check what an older installed version or an open record does with the change.
   6. **Read the decisions for the area** (decisions.md rows and skill rules that mention it), check the change against each, and follow the decision numbering rule.
   7. **Run the targeted tests for what you changed from a clean worktree** (the light gate, not the full suite, which CI runs), and scan the diff for private data (host names, local paths, addresses, client data).

   The wording above is the user's; tighten it only where it repeats what the surrounding skill already says, keep its meaning, and keep it general (any project's `BRAID.md` `gate` and `test`, not braid's own commands).
2. **Replace, don't add.** Lines that already cover parts of 1, 3, 5 and 7 (the **Evidence** rule, the proof lines, **Impact**, the gate line, "Deliver" step 0, the follow-ups) shrink to what the checklist doesn't say, and point to it from where they were. Keep what only those lines carry (the `Measured:`/`Found:` log labels, the `Proof:` line format, readiness tables, report.md's `## Verified` / `## Assumed or not checked` headings, which `braid accept` and `braid check` read). Report the skill's word count (`wc -w`) before and after; after must not exceed before.
3. **Every pointer stays true.** Other skills and docs that name a worker-skill rule by its place (for example braid-pm's "the evidence rule (braid-worker, "Work")") still find it.
4. `.agents/skills/braid-reviewer/SKILL.md`: one line: the worker has run the pre-PR self-check; the reviewer still checks everything, with no lighter bar.
5. `docs/decisions.md`: a `D0117.1` row per the Numbering paragraph (the checklist, replacing the scattered lines, the reviewer keeps its full bar), with the analysis numbers as the reason, and its dated line in `docs/decisions-history.md`'s decision log.

## Already decided

- The checklist's seven points and their order are the user's (2026-12-03); the worker words them, it doesn't change what they ask.
- The worker skill doesn't grow; the reviewer's bar doesn't drop.
- The skill and decision edits are asked for by the user in this item; the user merges the PR.
- Nothing personal in any commit: the other project is "another project using braid".

## Out of scope

- The coordinator and PM skills' own review rules, the brief template's structure, and any CLI change (`braid check`, `braid accept`).
- Running the checklist retroactively on open PRs.

## Completion

- [x] The seven-point pre-PR self-check is in the braid-worker skill, run before opening the PR and before each follow-up push
  Proof: the diff of `.agents/skills/braid-worker/SKILL.md`, quoted section and line numbers in report.md.
- [x] The scattered lines it covers are replaced by it, pointing to it, and every pointer from other skills and docs still finds its target
  Proof: report.md lists each replaced line (old text, new text) and each `rg` search for a moved rule's name, with its hits and what was done.
- [x] The worker skill is not longer than before
  Proof: `wc -w .agents/skills/braid-worker/SKILL.md` on `main` (6486d02b) and on the PR head, both numbers in report.md's Verified section.
- [x] The braid-reviewer skill says the worker ran the self-check and the reviewer still checks everything
  Proof: the one-line diff of `.agents/skills/braid-reviewer/SKILL.md`.
- [x] `D0117.1` is in `docs/decisions.md` with the analysis numbers as its reason, and its line in the decision-history log
  Proof: the diff of both files.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The docs check passes
  Proof: `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` (or the docs part of the gate) and `braid check`, exit codes and summary lines in report.md's Verified section; CI runs the full suite.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Add the seven-point self-check to the braid-worker skill, shrink the lines it covers (Impact removed, Evidence, proof line, gate line, step 0), add one reviewer line, add D0117.1 and its log line; check word count and docs gate.
