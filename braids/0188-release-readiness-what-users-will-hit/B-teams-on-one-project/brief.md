---
id: '0188/B'
title: "Teams on one project"
status: Planned
labels: ["kind:spike", "tier:M"]
dependencies: []
order: 20
---

# Teams on one project

## Goal

Spike. Question: what breaks or collides when several people, each with their own T3, agents and braids, work on one repository with braid, and what is the smallest useful team mode? The answer: a collision table for today, what a team mode needs, two to four options with trade-offs, a recommended first step, and sized follow-up braids. It feeds the user's decision whether to offer braid to teams, and 0188/D (what a shared store would need). Time box: one working day.

Expected size: report.md and sources.md, about 250 to 400 lines; run/ notes from the two-user simulation.

Method: braid-researcher. Look at about 15 sources: braid's own code for every shared resource below, and how three or four comparable tools handle several users on one repo (for example changesets or release-please for numbering on main, GitHub's merge queue, Linear or Jira for ownership, any multi-agent orchestrators with team modes). Read each one rather than its title, record each in `sources.md` in this folder in the braid-researcher source line format, and cite source ids (`[S1]`) for claims in `report.md`.

## Start here

- `src/braids/numbers.ts`, `src/braids/letters.ts`: how a new braid number and strand letter are picked; what two machines picking at once would get.
- `src/braids/requests.ts`, `src/board/record.ts`, `src/inbox/branch.ts`, `src/board/programme.ts`, `src/board/plans.ts`: the record branches (`braid-requests`, `braid-inbox`, `pm/<slug>`): who writes them, how pushes race, what a conflict does.
- `src/braids/holds.ts`, `src/braids/state.ts`, `src/board/route.ts`, `src/board/questions.ts`: holds, local `.braid/` state, and to whom the board routes a question (whose PM, whose user).
- `src/notify/`, `src/usage/`, `src/board/limits.ts`: notifications and usage pacing, today per machine.
- `src/braids/worktree.ts`, `src/braids/worktrees.ts`, `scripts/Install-Skills.ps1`: checkouts, and skills versions per machine.
- `docs/board.md`, `docs/autonomy.md`, `.agents/skills/braid-pm/SKILL.md`: the single-user assumptions written down.

## Change

- `braids/0188-release-readiness-what-users-will-hit/B-teams-on-one-project/report.md`, `sources.md`, `run/`. Nothing else.

## Already decided

- Research only: nothing is built; docs, skills, AGENTS.md and BRAID.md are not edited.
- "Team" means the user's words: each person has their own braid and their own T3, all on the same project. Not several people sharing one T3 or one board.
- Collisions are shown, not only argued, where it is cheap: a simulation with a local bare repository as `origin` and two scratch clones acting as two people (separate `BRAID_WORKTREES_DIR` and scratch state; no real GitHub remote, no board service, no T3 threads), in the worktree or temp folder, removed afterwards. No containers or VMs. Steps that need GitHub or T3 are marked `inferred:` with the code they rest on.
- Machine load (PM, 2026-12-22): the disk on C: is nearly full; keep the simulation small and delete it after; nothing on F:.
- Related to 0011 (Parallel independent strands, Backlog) and 0188/D: B covers several people; 0011 covers one coordinator's parallel strands; D covers the store. B names what it needs from D; it doesn't design the store.

## Out of scope

- Building any team feature; permissions on GitHub itself; external trackers (0188/C).

## Plan

1. Frame (braid-researcher Method 1): the decision is whether to offer braid to teams and what to build first; sub-questions per shared thing; candidate answers per row: safe / races but recovers / silent loss or wrong result / hard failure.
2. Code reading of each shared resource in "Start here" plus what it leads to (`src/braids/gitbranch.ts` for the record branches, `src/board/pm.ts` and `src/board/wake.ts` for routing and wakes, `src/braids/holdrecord.ts` for Hold all, `src/notify/config.ts`, `src/braids/limits.ts`), with file:line per finding.
3. Two-clone simulation, one script in `run/two-clones.sh`: a scratch folder outside the repository with a bare `origin.git` seeded from a tiny repo (BRAID.md, one braid), clones `alice` and `bob`, each with its own HOME/USERPROFILE/APPDATA/LOCALAPPDATA, `BRAID_WORKTREES_DIR` and git identity, the installed `braid` CLI, no T3 and no board. Cases: both `braid new` from one main (expected the same number); `braid new` after the other pushed (expected a new number); both `braid strand new` on one braid; both `braid ask` at once and both `braid note --idea` at once (expected both land); Bob's Hold all read in Alice's clone; two `pm/<same slug>` pushes; the two same-numbered braids merged into one main (`braid check`). Output to `run/two-clones.txt`; scratch folder removed at the end.
4. Comparable tools: changesets, release-please, GitHub merge queue, CODEOWNERS, Linear/Jira ownership, and one or two multi-agent orchestrators; each read, recorded in `sources.md`.
5. Write `report.md`: collision table, team-mode needs, options, recommendation, follow-ups, what D needs; then `braid check --changed` and the PR.

## Completion

- [ ] The collision table: for each shared thing (numbering of new braids and strands, `braid-requests`, `braid-inbox`, `pm/<slug>`, locks, holds, the board's questions and whose PM answers, notifications, usage pacing, checkouts, merges into main, skills versions): what happens today with two people, severity, and the evidence
  Proof: question: which shared things break with two users. Candidates per row: safe / races but recovers / silent loss or wrong result / hard failure. Deciding finding: a run/ note from the two-clone simulation (both pick a number at once; both push a record branch at once) for the rows it can show, else file:line, marked `inferred:`. Known bad case the simulation must catch: two `braid new` on two clones from the same `main` (expected: the same number; the note shows what happened).
- [ ] What a team mode needs (identity of who asked and who answers, ownership, permissions, shared versus personal state), and two to four options with trade-offs (cost, what changes for a single user, migration of existing data)
  Proof: each option in report.md cites the rows it fixes and the code it changes (file:line or module).
- [ ] The recommendation and the smallest useful first step, with proposed follow-up braids (title, goal, size, order), and what B needs from a store (input for 0188/D)
  Proof: the list in report.md; each item traces to a table row.
- [ ] Docs from BRAID.md `docs`: none edited (research only); report.md names the single-user assumptions it found in docs
  Proof: the PR's diff touches only this strand's folder.
- [ ] `sources.md` in this folder (per source: id, link, version, access date, how it was read, what it says, adopted or not and why), and `report.md` cites source ids for its claims
  Proof: `sources.md` in the PR, each source id cited in report.md.
- [ ] The PR changes only `braids/`, so the gate is `braid check --changed braid/0188-release-readiness-what-users-will-hit` (no npm gate)
  Proof: its output in report.md's Verified section.
- [ ] report.md written with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
