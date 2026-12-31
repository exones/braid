---
id: '0226'
title: "Reviews and proof go only as far as the harm"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Agents fix what is likely or does real harm, and stop there: rare or small findings go on the list, a review with nothing blocking ends the item, and a test of every combination is the exception. For everyone who runs braids.

Expected size: about 40 changed lines in 7 skill files, and the net length of the skills doesn't grow.

## Cause

Optional suggestions of a review become fix rounds and new strands, each new head asks for another review even when only a text changed, "wrong behavior" blocks however rare and harmless it is, and no rule limits how much proof is enough. The user, on 2026-12-31: "we have to fix bugs, but we also have to assess the severity of the bug and the probability of occurrence against additional work [...] if it's a bug in numbers, for sure we have to fix it".

## Change

The meaning of the four rules is settled; the wording may get shorter. Each rule stands in one place in full, and the other places point to it.

1. **The blocking bar follows the harm** (`braid-reviewer`, "Blocking bar", and the report's shape):

   > A finding of wrong behavior says how likely a user meets it, how bad it is, and how easy it is to notice and undo. It blocks when it is likely, or when it is bad and hard to notice or undo: lost work or data, a wrong number, a security hole, private data getting out, a merge, delete or send that shouldn't happen. A rare fault that is easy to notice and repair is a suggestion, and so are wording and a display fault that doesn't stop the user.

   The other entries of the bar stay as they are.

2. **"Not blocking" means finished** (`braid`, "Accept and hand over" step 1; `workflow.md`, the table "Gaps and the inbox"; `braid-pm`, "Checking the result live"):

   > A review with nothing blocking ends the item's work. Its suggestions, and small errors in docs or reports, become leftovers: no fix round, no new strand, no wait before the merge. They are fixed in the same PR only when it goes back to its worker for a blocking finding anyway. Only the user turns one into work of its own.

   A live check's remarks are judged by the same bar: what doesn't block is listed, and the merge goes on.

3. **Changed code gets a re-check, whatever the reason** (`braid`, "Accept and hand over" step 1; `autonomy.md`, condition 7; `workflow.md`, "Acceptance" and "Tiers"; `fast-lane.md`):

   > A new head gets a re-check when code changed since the reviewed head, whatever the reason (a blocking fix, a red check, a merge conflict, a wish of the user). Changes only to texts, docs, briefs, reports or logs, and a merge of `main` without conflicts, get none: name them in the handover with the reviewed head, rely on CI at the new head, and accept with the earlier review's link.

   In a project whose product is its agent instructions, those files count as code, and a wrong instruction in them as wrong behavior, not wording.

4. **Proof follows the harm** (the brief template's Completion section, which planners and workers both read; one pointer in `braid-worker`, "Work"):

   > Prove normal use and each risky path once. Try every combination only where money or data can be lost, and there too first group the cases that behave alike and test one of each group. Elsewhere take a sample and say so.

## Already decided

- By the user (2026-12-31): the four rules, as a draft that the user reviews in the PR and merges.
- How big a strand should be doesn't change here.
- No level per project ("how far to go" in a project's `AGENTS.md`) yet; that stays an open idea.
- Security stays with the user in every preset, and the lines on private data stay as they are.
- By the PM: tier S on the fast lane, as the texts are settled; the reviewer goes deep all the same, since every project reads these files.

## Out of scope

- Changes to the CLI. If `braid accept` or another command refuses what rule 3 allows, stop and tell the PM.
- Shortening the skills beyond the passages touched, `AGENTS.md` and `BRAID.md`.

## Completion

- [x] Each rule stands in full in exactly one skill file, and no passage in the skills or the docs contradicts it.
  Proof: report.md lists the searches for "blocking", "re-check", "new head", "suggestion" and "leftover", with each hit judged as fits, changed or not about this.
- [x] `braid accept`, with and without `--preset`, takes a head that is newer than the reviewed one when only texts changed.
  Proof: report.md names the lines of the code that compare heads, and a test that covers it or a run on made-up data.
- [x] The skills aren't longer than before in total.
  Proof: character counts of the changed skill files before and after, in report.md.
- [x] Four short examples read the way the rules mean: a wrong sum in a rare case blocks; a cut-off label doesn't; a corrected sentence after the review needs no re-check; a fix of a blocking bug does.
  Proof: report.md quotes for each the sentence that decides it.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, and `docs/decisions.md` records the four rules with their reason.
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, and report.md is written with its Impact, Verified and Assumed or not checked sections.
  Proof: the gate's output in report.md.

## Plan

Skill wording only, no CLI code. Full text of each rule: 1 in `braid-reviewer` (blocking bar), 2 and 3 in `braid` ("Accept and hand over" step 1), 4 in the brief template (Completion); the other places point to them. Trim the touched passages so the skills don't grow. Update `docs/decisions.md` and any doc made untrue. Show that `braid accept` takes a newer head with a throwaway test on made-up data.
