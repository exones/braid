# 0118 (A single-strand braid runs as a story): report

## What changed

- Braid skill, Plan step 4: "work for one PR is a story (a braid with no strands: one set of work, one worker, one PR into `main`)"; "A plan with exactly one strand is a story ... strands need two or more (the docs strand below doesn't count)"; strands are sized "like the PR a normal developer would open (a coherent change, roughly up to a day), split only at a real boundary, never per file, layer or step (D0118.1 lists the boundaries)"; before the plan is shown, merge strands that always change together or are too small to review alone.
- Braid skill, step 5 Docs: "A story has no docs strand, and the docs strand doesn't count as a strand: a plan with one work strand is a story whose brief carries the docs box." The workflow's Docs bullet says the same.
- Workflow, first bullet: a story is "a braid with no strands: one set of work, one worker, one PR into `main` (a plan with exactly one strand is a story)"; a goal is a braid with two or more strands, each sized like a normal developer's PR.
- braid-pm, "Slicing a goal into braids": item 4 now says "A strand may be a technical step only at a real boundary (item 9)", keeping that only the final PR into `main` must be an increment; new item 9: a braid whose work is one strand is a story, strands only for two or more, never split per file, layer or step.
- "Adjusting the plan": a goal whose strands drop or merge down to one stays a goal, since it already has its branch.
- `D0118.1` in `docs/decisions.md` (with the docs-strand clause) and its dated line in `docs/decisions-history.md`; reason: two PRs, two CI runs and two merges for one set of changes, again per needless split.
- Brief amended with the two additions (Goal, Change 6 and 7, two Completion boxes).
- Review round 1 changes are all included above.

## Grow and adjust

Read against the rule and unchanged: "Phases" turns a story's branch into the braid branch and adds the strands (the first says what is already done, so two or more); "Prerequisite of a lone story" becomes phases; the workflow's Grown story row is unchanged. No contradiction.

## Code

No code change needed. Story vs goal is decided by strand count, not a label: `src/commands/done.ts:355` (`strands.length > 0 ? "final" : "story"`), `src/commands/start.ts:89` (refuses `braid start` of a braid with strands only). A search of `src` for `kind:goal`, `kind:story` and `"goal"` finds no label rule in `braid check` or elsewhere (only `src/braids/plan.ts` field names). A braid created with `braid new` and no `braid strand new` is already a story.

## Docs checked

Unchanged (still true): `README.md` (braid is a story or a goal), `docs/getting-started.md`, `docs/braids-format.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`. Updated: `docs/decisions.md`, `docs/decisions-history.md`.

## Verified

- `braid check` and `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1`: both pass (see the PR checks).
- Code lines above: read in the checkout.

## Assumed or not checked

- assumed: the wording change in the skills needs no install-time check; the full gate runs in CI.

## Impact

Skill text read by coordinators and the PM, decisions docs. No code, no CLI behaviour. Existing goals with one strand are untouched (out of scope).

For later items: none
Needs the user: none
