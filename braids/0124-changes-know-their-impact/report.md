Braid 0124 (Changes know their impact) makes every strand and story name its impact by area, and makes the braid add the impacts up into its Completion boxes, which shape the closing strands. Three strands: 0124/A (PR #520) adds the code check, 0124/B (PR #523) writes rules 1 to 7 into the skills, 0124/C (PR #524) brings the docs up to date and adds the AGENTS.md checklist page, with braid's own AGENTS.md as its first example. Every Completion box holds; nothing is left open in the goal. One gap outside the plan is a leftover (the presets' scope text).

Decisions: the user approved the plan (fresh-blanket-su0d, answered B by mistake, changed to A in chat: "Change of answer fresh blanket a", logged); the PM reworded 0124/B's box 2 proof (friendly-lamp-m8j5 A). Coordinator: `braid check` covers strand and story reports only, not a goal's own report (two goal reports on main, 0126 and 0132, would otherwise have failed CI); 0124/A's and 0124/B's docs impacts extended the docs strand 0124/C rather than adding boxes; the checklist is its own page.
For later items: 0134 (Sprinters belong to their programme) and 0139 (Skills diet 2) start from this braid's skills once it is in main. Leftover 2026-12-06-dfpt: the shipped presets careful and steady (src/braids/presets.ts) still list "the goal or a Completion box changes" as scope, without the impact-box exception.
Needs the user: process: the braid skills (braid, braid-worker, braid-reviewer, braid-pm, the brief template, the stop cases, incl. the PM's PM-run line) and AGENTS.md (new ## Impact areas) change; the merge into main is the user's.

## Impact

- affected components: `braid check` (every agent, CI's plan-only path, `braid check --changed`, the board's readiness and the backlog import): strand and story reports from braid 0124, or a later `evidence-from`, need a non-empty `## Impact` (0124/A).
- affected components: the braid skills, installed into every project through `scripts/Install-Skills.ps1`; running coordinators, workers, reviewers and PMs follow the new rules from their next skill read (0124/B). Braids planned before keep the old PM-run line.
- upgrade: other projects' strand and story reports from their braid 0124 on need the section; their earlier braids are never checked. Skill news to running coordinators and PMs after the merge is the PM's.
- docs: README, getting started, the new docs/agents-md.md, autonomy, braids-format, cli, decisions (D0124.1 to D0124.4), roadmap (0124/A and 0124/C).
- agent instructions: AGENTS.md gains `## Impact areas` (0124/C).

## Verified

- Each strand merged after an independent review with nothing blocking and green CI on the merged head: 0124/A #520 at 0eb9d29 (review https://github.com/exones/braid/pull/520#issuecomment-IC_kwDOVh0z3c8AAAABvMO9ow), 0124/B #523 at 1000361 (re-check https://github.com/exones/braid/pull/523#issuecomment-7462651563), 0124/C #524 at ea6ba59 (review https://github.com/exones/braid/pull/524#issuecomment-7462953240); the braid's log entries of 2026-12-06.
- `braid check` with 0124/A's code on the braid branch after merging main (136 braids, 265 strands): `braids OK`, run by the coordinator on 2026-12-06 with `node dist/cli.js check`.
- Rules 1 to 7 each in the skill of the role that applies it, once: 0124/B's report map and the deep review of #523.
- A worker given main's skill writes no impact by area, no listed search with hits and no data-change steps; given the branch's skill it does: 0124/B's `run/skill-proof.md` (four fresh subagents).
- Skills grew by 386 words (18365 to 18751): 0124/B's report, `wc -w`.
- The AGENTS.md checklist page cites a real reader for each line, and braid's AGENTS.md follows it: 0124/C's report and the review of #524.

## Assumed or not checked

- inferred: the hand trial in another programme (three braids planned with an Impact estimate) supports the rules; no trial report exists (the PM, 2026-12-06), so its findings are assumed, not yet reported.
- assumed: main's skill already finds a second reader of a shared piece (its rg rule), so what 0124/B adds is the structured record, not the search itself; measured on one made-up case only.
