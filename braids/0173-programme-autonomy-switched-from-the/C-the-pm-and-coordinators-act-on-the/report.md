# 0173/C report: The PM and coordinators act on the programme autonomy

## What changed

- **braid-pm skill.** "Answering coordinators" now opens with "The programme's preset decides": the PM reads `braid programme autonomy <slug>` at each wake where it decides or merges. The preset's table says, per stop case, whether the PM decides or brings it to the user, and `AGENTS.md`'s hard limits still win. The cost-of-reversal test stays for rows that leave room for judgement ("when …") and for what no row covers (a plan, a fix round).
  - "Taking a goal" step 5 tells the user who merges into `main` under that preset. The coordinator's launch message sets no `--autonomy`, so braids run on the project default.
  - The exception line keeps only the PM's thread and "merge into main only on the PM's go". The paragraph after it says the braid's own preset decides its asks and strand merges, and that the programme's preset never overrides it.
  - "Checking the result live", Pass: with green CI and `merge: all` now, the PM tells the coordinator to merge with `braid accept <id> --head <sha> --review <link> --merge --programme`. Otherwise it forwards the handover to the user, as before.
  - "Running" item 8 handles the board's `Autonomy: …` message. The PM rereads the preset and tells each coordinator whose handover changes hands. A handover the PM already forwarded stays the user's.
  - The digest names the programme's preset and its until-time. It lists PRs that are ready to merge only when the preset lacks `merge: all`.
- **braid skill, "Launched by a PM".** The PM's go merges into `main` only through `braid accept … --merge --programme` (the user's recorded request, checked by the CLI). Otherwise only the user's own answer does. The braid's own preset says which cases go to the PM, and its `PM-run` line says a merge into `main` waits for the PM's go.
- **`AGENTS.md`.** One sentence on the hard limit about merges into `main`: while a programme's autonomy has `merge: all` (`free`), that setting is the user's recorded, time-bound request for its PM to have stories and final PRs merged after a passed live check and green CI (`braid accept --merge --programme`). Nothing else in the file changed.
- **`docs/autonomy.md`.** "Which preset a braid runs on" describes the two layers. The braid's own preset governs its coordinator. The programme's preset governs the PM and who merges into `main`, and it never overrides the braid's. Since 0173 the `PM-run` line is the short one.
- **`docs/decisions.md`.** D0173.3 records the two layers, the shorter `PM-run` line, launches without a preset, and the `AGENTS.md` reading of `merge: all`, quoting the user's decisions.
- **`.agents/skills/braid/assets/braid-md.md`.** The BRAID.md template shows `checks: [<the check names that must be green>]` in place of `checks: []`, which now reads as `all` and makes `braid check` warn. This was a non-blocking point from the review of #611.

Why: these are the braid's decisions 2 and 3 (soft-lantern-dsag) and curly-helmet-fb2n point 3. A braid keeps its own preset, and the programme's `free` becomes the only path by which the PM's go merges into `main`. The CLI checks that path.

Docs updated: `docs/autonomy.md` and `docs/decisions.md`. Unchanged: `README.md` (its PM line covers live checks, not who merges), `docs/getting-started.md` (`free` "merges everything, `main` included" is still true of a braid preset), `docs/cli.md` (0173/A already documents `accept --programme` and `programme autonomy`), `docs/board.md` (the card control and the `Autonomy:` message belong to 0173/B), `docs/braids-format.md`, `docs/roadmap.md`, `docs/development.md`, `docs/npm-distribution.md` and the CLI help. None of them names the PM setting `free` on braids.

Commands the skills name, each checked against `node dist/cli.js --help` (built at this branch):
- `programme autonomy <slug> [<preset>|none [--until <iso|16:30|2h> [--then <preset>]] [--by user|pm]]`
- `accept <id> [--head <sha>] [--merge [--preset|--programme]]`. Its flags in the help line are `--head --log --merge --preset --programme --review`. `--thread` is parsed in `src/commands/done.ts:506`, as the skill's existing `--preset` merge already uses it.
- `forward <name>|<id>`

Anything open: older PM-run braids keep their long `PM-run` line and their `free` preset, as the brief says. Only new launches use the short line.

For later items: 0173/D could add a line to the PM's client notice saying that PM launches no longer set `free` and that the PM now reads the programme's preset. That is a running-PM behaviour change.

Needs the user: none. These skill and `AGENTS.md` changes are the ones the user asked for in decision 3. The user merges the final PR.

## Impact

- components: the skills `braid-pm` (SKILL.md: asks and merges by the programme's preset, launches without `--autonomy`, the short `PM-run` line, the `Autonomy:` message) and `braid` (SKILL.md "Launched by a PM": a merge into `main` on the PM's go only through `--programme`). I searched for the old text (`autonomy free`, "keeps `main` the user's", `PM-run`) across the skills, docs, src and tests. The only hits outside the two skills are `docs/autonomy.md` (updated) and code and tests that parse only `PM-run (thread <id>)` (`src/commands/requests.ts:69`), which the short line keeps.
- docs: `docs/autonomy.md` (the two layers), `docs/decisions.md` (D0173.3), `AGENTS.md` (the `merge: all` sentence) and the BRAID.md template's `checks` line.
- client communication: running PMs need to hear, after the final merge into `main`, that they read `braid programme autonomy`, launch braids without `--autonomy free`, use the short `PM-run` line, and merge into `main` only via `--programme` under `merge: all`.

## Verified

- Neither skill got longer. `wc -w` before (`git show HEAD:<file> | wc -w`) and after: braid-pm 4875 → 4873, braid 8356 → 8352.
- `AGENTS.md` changed by one added sentence on the "Hard limits" merge bullet: `git diff AGENTS.md` shows only that line changed.
- The commands named exist with those flags: `node dist/cli.js --help` lines above (after `npm ci` and `npm run build`, both exit 0).
- The worker gate: `npm run verify` exit 0 in 14 s. Output: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=2703`, then `select-tests: no tests, typecheck or build: only docs changed`. The picker (`npm run verify -- -List`) suggested no tests. I added `test/facts.test.ts` because `AGENTS.md` and the skills are process facts there: `npm run verify -- -Tests test/facts.test.ts` gave `ℹ tests 17`, `ℹ pass 17`, `ℹ fail 0`, exit 0, in 106 s. No test reads the BRAID.md template or the skill text, so I dropped none.
- `braid check`: `braids OK: 166 braids, 311 strands`.

## Assumed or not checked

- not checked: no live PM run under the new text. The PM acting on `merge: all` end to end is 0173/B's live run and the braid's final check.
- inferred: the board's `Autonomy: …` message text starts with `Autonomy:`, as the brief names it. 0173/B builds it and may word it differently.
