---
id: '0188/E'
title: "Teams: the options per concern"
status: Planned
labels: ["kind:spike", "tier:M"]
dependencies: []
order: 35
---

# Teams: the options per concern

## Goal

Spike, an addendum to 0188/B (Teams on one project). Question: for a team where each person runs their own T3, board and agents on their own machine, all on one GitHub repository, what are the possible designs per concern, and what does each cost and risk? B's merged report gives the collisions and a recommended git-only path; the user (2026-12-22, via the PM) wants the full picture first and decides later, so this report lays out options and recommends nothing as settled (a leaning, if any, labelled as a leaning). It feeds 0188/D's team table and the braid's final comparison. Time box: half a working day.

Expected size: report.md and sources.md, about 200 to 300 lines.

Method: braid-researcher. Start from B's report and sources; add sources only where a design needs them (for example how other tools give one person ownership of a task and route its questions). Read each one rather than its title, record each in `sources.md` in this folder in the braid-researcher source line format, and cite source ids (`[S1]`) or B's rows for claims in `report.md`.

## Start here

- `braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/report.md` and its `sources.md`, `run/two-clones.txt`: the collision table (rows 1 to 17), what a team mode needs, the four options, F1 to F7.
- The code B cites for each concern: `src/braids/numbers.ts`, `src/braids/requests.ts`, `src/board/route.ts`, `src/board/questions.ts`, `src/braids/holds.ts`, `src/board/acting.ts`, `src/notify/config.ts`, `src/usage/`, `src/board/limits.ts`.

## Change

- `braids/0188-release-readiness-what-users-will-hit/E-teams-the-options-per-concern/report.md`, `sources.md`. Nothing else.

## Already decided

- Research only: nothing is built; docs, skills, AGENTS.md and BRAID.md are not edited; B's report is not rewritten (this is its addendum).
- The setup: each person has their own machine, T3, board service, agents, `~/.braid` and provider accounts; all push to one GitHub repository.
- The user's constraint, to be shown per design: **requests are per person.** "If I took the implementation, it's me who answers and not the team." A braid's questions go to the person who owns it, not to everyone.
- This strand covers designs that need no new store (git and the record branches, as today or extended) and designs common to every store (identity, ownership, routing). GitHub issues as the store is 0188/C's; a database is 0188/D's. E names, per concern, where C's or D's options would plug in, without judging them.
- No new simulation is needed; if a design's claim needs a run, a small scratch run as B did (local bare repository, no GitHub, no T3, no board, no containers), deleted after.

## Out of scope

- Building anything; judging GitHub issues or a database as stores (C, D).

## Plan

1. Frame (decision, sub-questions per concern, candidate designs, assumptions) at the top of report.md.
2. Per concern, a table of designs: pros, cons, size and what it touches, fragility (offline, conflicts, one person behind), cost to run, and how it keeps requests per person. Evidence: B's rows and R1, braid's code at this strand's base (file:line), and outside sources only where a design rests on how other tools do it (ownership, routing, away cover, identity in Git).
3. Ownership defined once (who owns, hand-over, owner away) as its own concern, and a per-person-requests table across all designs, starting from today's routing (`src/board/pm.ts` `routeOf`, `src/braids/requests.ts` `To`). Note: `src/board/route.ts` is the board's URL routing, not question routing.
4. Mixes and orderings, with F1 and F2 placed; a leaning only if labelled.
5. sources.md (B's sources referenced as B-S<n>, new ones from S1), gate `braid check --changed`, report sections. No scratch run unless a claim needs one.

## Completion

- [x] For each concern (numbering, requests and questions, holds, ownership, boards and T3 per person, notifications, pacing), the possible designs (at least two per concern where two exist), each with: pros; cons; how complex it is to build (rough size S/M/L and what it touches); how fragile it is (failure modes, offline use, conflicts, what breaks when one person is behind); and what it costs the user to run
  Proof: one section or table per concern in report.md; each pro, con and fragility cites a B row, file:line, a run note or a source id, else it is marked `inferred:` and listed under Assumed or not checked.
- [x] Per design, how it keeps requests per person (a braid's questions go to its owner), with ownership defined (who owns a braid, how it changes hands, what happens when the owner is away)
  Proof: a row or column per design for this constraint, citing the code that routes questions today (`src/board/route.ts`, `src/braids/requests.ts`) and what each design changes.
- [x] Mixes and orderings: which designs combine, which first steps keep later options open, with B's F1 and F2 placed among them; nothing recommended as settled, a leaning labelled as one
  Proof: the list in report.md, each item tracing to the concern sections.
- [x] Docs from BRAID.md `docs`: none edited (research only)
  Proof: the PR's diff touches only this strand's folder.
- [x] `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids or B's rows for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [x] The PR changes only `braids/`, so the gate is `braid check --changed braid/0188-release-readiness-what-users-will-hit` (no npm gate)
  Proof: its output in report.md's Verified section.
- [x] report.md written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
