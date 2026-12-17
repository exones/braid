---
id: '0174'
title: "Done is Done: one lane state every reader uses"
status: Working
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0075', '0170', '0173', '0130']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, plan row P76. A braid's lane reads right: Done is Done. Today braids stay Working after their story or final PR merged into `main`, or after their row was dropped, so the board shows too many Working braids and nudges Done braids as idle (seen in two projects; one programme showed six such braids). After this braid a story's or final PR's merge into `main` is recorded as Done in one place that every reader uses (`braid status`, `braid list`, the board, `braid check --plan`); a braid whose branch is gone on origin reads from `main` or the record; a status change never edits the user's working tree; a Working braid with no running thread, no open PR and no recent log is marked stale; and the board nudges no Done braid.

A user can try after it: in a scratch repo, merge a story's PR into `main`, delete its branch on origin while a stale local worktree still has it checked out, and see Done at once in `braid status`, `braid list`, `braid check --plan` and the board.

Leftovers it takes: 2026-12-16-eybz (check --plan and status read Done from different sources), 2026-12-16-1gdq (a stale local branch gone on origin reads Working; the record never gets Done; a hand-edited status the record doesn't carry), 2026-12-16-o0s0 (`braid edit --status Done` leaves an uncommitted brief in the main checkout), 2026-12-16-r2v7 (braids stay Working; nothing flips the lane; stale marking). Related: 2026-12-16-7a8v (the idle nudge; already fixed by 0172, kept only as the nudge's regression case).

## Causes found at planning

Read from the code on `main` at 07ea5339; the strands confirm each with a failing test before fixing it.

- One reader, `statusOf` (`src/braids/lifecycle.ts`), decides an item's status from the record's moves, then a merged PR, then the stored status. Done is no event (D105): it exists only where the reader also read GitHub and found the PR (the 500 newest PRs, or the accepted event's PR link).
- `braid check --plan` (`src/cli.ts`, the `check` branch) reads `loadBraids(root)`: the working tree's stored statuses only, no record, no PRs, no branches. So a braid `braid status` reads Done (from its merged PR) is "not Done" to the plan check (eybz).
- `loadLiveBraids` (`src/braids/branches.ts`) reads each item's brief from its newest branch copy not merged into HEAD, local branches included. A local braid branch deleted on origin, kept in a worktree (or with a commit after the merge), wins over `main`'s copy, so its stale stored `Working` is the fallback whenever the PR read misses (1gdq: "Working / branch local").
- `braid edit --status` writes the brief in the checkout it runs in, also the user's main checkout, and records only Backlog and Planned (o0s0); `braid drop` and `braid backlog` already record a move away from the brief's branch and leave the working tree alone (0162/A).
- `braid check` warns on a brief behind the record (`behindRecord`), but not on a stored Done the record and the PRs don't carry (1gdq).

## Already decided

- Programme rule (the user, 2026-11-22): "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests". One CLI call records and checks a state; no new state file or record kind where the record can carry it; skills no longer, or shorter.
- No skill, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` edit is planned: the skills already say "Done (its PR merged)" and "a status changes only through a command". If a strand finds a skill sentence made untrue, it goes to the PM as a proposal, not into the PR.
- Where Done is recorded and what a reader trusts is a contract other braids and projects read: the plan request asks the PM (key `architecture`); the strands follow its answer, recorded in this braid's log.
- No new status word and no new lane: "stale" is a marker on a Working card and line, derived, not stored.
- Older briefs, records and installed CLIs in other projects keep reading: an item merged before this braid, with no Done on the record, still reads Done from its merged PR; an older CLI skips an event kind it doesn't know (`eventOf` already does).
- Related to 0075 (Lifecycle off the code branches, Done): this braid extends its record (`lifecycle/<item>.json` on `braid-requests`) and its one reader `statusOf`; D105 is narrowed, not replaced: no head of a code branch moves for bookkeeping.
- Related to 0170 (Inbox sweep, Working): 0170/B changes `braid clean` and 0170/D the board's lanes, files this braid touches. 0170's final PR merges into `main` first; this braid merges `main` into its branch before its final PR (and before a strand's PR if that strand conflicts).
- Related to 0173 (Programme autonomy, Planned): both may touch the plan reading (`src/braids/plan.ts`, `braid check --plan`). Whichever merges second merges `main` first; no order otherwise.
- Related to 0130 (Planning and Moved statuses, Backlog): it adds status words later; this braid adds none, and its one reader is where 0130's words will go.

## Out of scope

- New statuses or lanes (0130). The idle nudge's own logic, fixed in 0172 (7a8v), except a regression test that a Done braid gets no nudge.
- Changing who merges, or `braid accept`'s checks.
- Skills, `AGENTS.md`, `CLAUDE.md`, `BRAID.md`.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [ ] A story's or final PR's merge into `main` reads Done in `braid status`, `braid list`, `braid check --plan` and the board at once, from the one source the PM chose
  Proof: 0174/B's scratch-repo run (`run/` in its folder): a story's PR merged, the four readers' output side by side, all Done; the same run on `main` before this braid shows at least one reader not Done (the known bad case).
- [ ] A braid whose branch is gone on origin, with a stale local worktree still holding it, reads Done from `main` or the record, not Working from the stale copy
  Proof: the same scratch run, with the origin branch deleted and the local worktree kept; `braid status` prints Done.
- [ ] No status command edits a working tree that isn't the brief's own branch; each records the move on the record or refuses and names the command
  Proof: 0174/A's tests: `braid edit --status Done` run in a main checkout leaves `git status` clean.
- [ ] A Working braid with no running thread, no open PR and no recent log shows stale in `braid list --open`, `braid status` and the board, and the board nudges no Done braid
  Proof: 0174/B's tests, and its scratch run's board read.
- [ ] Older items still read as before: one merged before this braid, with no Done on the record, reads Done from its PR
  Proof: a test with a record that has no Done event and a merged PR.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0174/B's report.md lists each doc checked as updated or unchanged.
