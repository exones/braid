---
id: '0151'
title: "Strand ids go past Z: AA to ZZ"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. Long braids in a large project now reach strand X (one has used up to W). The user, 2026-12-11: "What will happen after the X letter? Is it covered? Or there will be some error?", then: "it should be done with a speedrunner because we are approaching this limit and I don't want errors to arrive."

Cause: a strand id is one capital letter. `nextLetter` (`src/braids/numbers.ts`) returns null after Z and `braid strand new` refuses ("no strand letters left in <n> (Z used)"); the single letter is also fixed in about fifteen patterns (`[A-Z]` in `src/braids/brief.ts` STRAND_ID, `store.ts` STRAND_FOLDER, `branches.ts` STRAND_BRANCH and the path pattern, `numbers.ts` PATH, `title.ts`, `worktrees.ts`, `clean.ts`, `done.ts`, `facts.ts`, `inbox.ts`, `start.ts`, `src/trace/*`, `src/usage/transcripts.ts`, and any in the board's client code).

After this story, after Z comes AA, AB … AZ, BA … ZZ (676 more strands per braid). A two-letter id works everywhere a one-letter id works today: `braid strand new`, folders (`AA-<slug>`), branches (`braid/<n>/AA-<slug>`), ids (`0046/AA`), thread titles, `braid check`, `list`, `status`, `view`, `launch`, `accept`, `clean`, logs, usage, the board and its cards. Only after ZZ does `braid strand new` refuse, with the same kind of message.

## Already decided

- Continue after Z with two capital letters; never reuse a free letter in the gaps (the rule "a dropped strand's letter is never reused" in the workflow and D34 stays).
- Order: shorter id first, then alphabetical (Z before AA, AZ before BA), everywhere strands are sorted or "the highest letter" is taken.
- One-letter ids, folders and branches keep working exactly as today; no migration.
- Three or more letters are not accepted.
- Write the rule in the workflow reference (`.agents/skills/braid/references/workflow.md`, strand naming) and the docs that describe the id format, and a decision row in `docs/decisions.md` with the user's words above. The skill text change is the user's to merge, like the rest of this PR.

## Completion

- [ ] `braid strand new` after Z creates AA, after AZ creates BA, and refuses only after ZZ
  Proof: unit tests on `nextLetter` and on `braid strand new` in a fixture braid with a Z strand, failing on the old code.
- [ ] A two-letter strand reads, checks, sorts and resolves like a one-letter one in the store, branches, titles, worktrees, clean, logs, usage and the board
  Proof: unit tests per pattern touched (folder, branch, id, thread title, path), plus `braid check`, `list`, `status` and `view` on a fixture braid with strands Y, Z and AA showing them in order Y, Z, AA.
- [ ] The board shows a two-letter strand card
  Proof: one screenshot from the board's demo data with an AA strand, in the report.
- [ ] Docs and decisions say so
  Proof: the diff of the workflow reference, the id docs and `docs/decisions.md` in the PR.
- [ ] report.md written: what changed, the screenshot, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.
