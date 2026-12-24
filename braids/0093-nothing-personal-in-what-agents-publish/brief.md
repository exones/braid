---
id: '0093'
title: "Nothing personal in what agents publish"
status: Working
labels: ["kind:story", "tier:L", "ask:security"]
dependencies: []
related: ['0092']
delivery: epic
autonomy: free
---

## Goal

braid is a public repository, and so are its record branches. Everything braid's agents write there is published. This braid keeps personal or private data of the user, their machine and their network out of it: a rule in the skills and a test, a clean current tree on `main`, and commands that refuse such details in the text they publish. The user's words and the PM's scan are in [background.md](background.md). Programme pm/autonomous-dev-machine, plan row P44.

- 0093/A: the reviewer rule, the cleanup of the tree and the home folder path test: the story the user approved on 2026-12-21, unchanged.
- 0093/B: the record commands refuse private details, the user's idea 2026-11-29-bii6, added on 2026-12-22.
- 0093/C: a wording fix in the decisions record, found by the review of the final PR.
- 0093/D: `main` with 0191/A comes in, and `braid new` uses this braid's check.
- 0093/E: two test files follow a test rule that came with `main`.

## Already decided

- It grew from a story into two strands on the PM's Go of 2026-12-22. 0093/A goes into `main` first, through an early PR from this braid's branch; 0093/B starts after 0097/C is in `main` and comes with the final PR.
- No docs strand: both strands update the docs they make untrue in their own PR, and only the command reference and the decisions record are expected to change.
- The user merges the PRs into `main`: the braid changes skills.
- Identifiers are described generically in briefs, logs, reports, PR text and board asks. Git history isn't rewritten here; whether to rewrite it is the user's separate, open decision.
- Related to 0092 (Shorter skills: a small core, rules in code, a light path, Backlog on `main`): it later shrinks the same skills. This braid merges first; 0092 keeps the rule.

## Out of scope

- `BRAID.md`, `AGENTS.md`, `CLAUDE.md`.
- Rewriting Git history, and cleaning what the record branches already hold.

## Completion

- [x] The skills make personal or private data in a PR a Blocking finding, no identifier of this machine is left in the tree on `main`, and a test fails on a home folder path
  Proof: 0093/A's boxes, each ticked with its proof; the counting script on the final PR's head gives 0 for each kind 0093/A cleaned.
- [x] The commands that publish text on a record branch refuse private details, name what they found, and never lose an answer the user typed
  Proof: 0093/B's boxes, each ticked with its proof.
- [x] report.md written: what the braid delivered and what stays open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the final PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
