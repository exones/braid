**0126: braid-experimenter: trustworthy measurements and comparisons**

## What the braid delivered

- 0126/A (Research: how to compare runs you can trust (2026)), PR #470: a research report with 29 sources (`A-research-how-to-compare-runs-you-can/sources.md`), 15 proposed rules and a result shape that allows "cannot decide"; it checked the 19 field lessons in [lessons-client-a.md](lessons-client-a.md) against the literature (none contradicted, 10 sharpened).
- 0126/B (The braid-experimenter skill and how items load it), PR #474: `.agents/skills/braid-experimenter/SKILL.md` with 15 rules, each citing the user's six rules, a source id or a field lesson, shipped with `references/sources.md`; the `experiment` label, which `braid launch` reads to add "Also use the braid-experimenter skill" to a worker's and a reviewer's task; one pointer line each in the `braid`, `braid-worker` and `braid-reviewer` skills; the installer's test list names the new skill.
- 0126/C (Docs: braid-experimenter), PR #477: README, getting-started, cli, braids-format and the decisions record (D0126.1) describe the skill and the label.
- The braid branch merged `main` (0104 Fast fixes and bounded threads and others) for the final PR; the conflicts were docs only (decisions, decision history, the `braid launch` row in cli.md), resolved by keeping both sides.

## Completion

All five boxes hold; none is left open.

## Decisions

- The user: a separate skill, a short research step first (the plan).
- The PM, with the plan: loading by the `experiment` label read by `braid launch`.
- Decided under the preset (logged): 0126/B's `references/sources.md` in the skill and keeping all 15 rules; merging the strands into the braid branch.

## Verified

- Skill and rule sources: 0126/B's report maps each rule to its source (its "Rules mapped to the skill" table); the review of #474 checked it (deep review, one blocking cross-reference fixed).
- Launch loading: 0126/B's launch test fails before and passes after the change (`tests 8, pass 7, fail 1` → `tests 8, pass 8`); CI green on #474 and #477; CI on this PR runs it again after the merge of `main`.
- Pointers only: #474's diff of the three general skills adds one line each (reviewed).
- Sources: `A-research-how-to-compare-runs-you-can/sources.md`, cited by 0126/A's report (#470 merged, reviewed).
- Docs: 0126/C's report lists each doc from BRAID.md `docs` as updated or unchanged; review of #477 not blocking.

## Assumed or not checked

- inferred: a live review launch shows the experimenter line (shown by 0126/B's unit test with a stubbed `gh`, and live only for a worker launch).
- After the merge of `main`, `braid launch --role sprinter` for an item labelled `experiment` also gets the experimenter line (the condition is "not research"); the docs say worker and review. A sprinter item is a tier S fix, so this is unlikely to matter; captured as a leftover.
