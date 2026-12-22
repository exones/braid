# 0173/C report: The PM and coordinators act on the programme autonomy

## What changed

- **braid-pm skill.**
  - **The programme's preset decides.** "Answering coordinators" now opens with that rule. The PM reads `braid programme autonomy <slug>`, which now prints the preset's text, at each wake where it decides or merges. The preset gives, per stop case, whether the PM or the user decides. `AGENTS.md`'s hard limits still win. The cost-of-reversal test stays for rows that need judgement and for what no row covers.
  - **Who merges into `main`.** "Taking a goal" step 5 tells the user who merges into `main` under that preset.
  - **Launches.** The launch message sets no `--autonomy`. The `PM-run` exception line keeps only the PM's thread and "merge into main only on the PM's go". The braid's own preset decides its asks and strand merges, and the programme's preset never overrides it.
  - **Pass.** With green CI and `merge: all` now, the PM tells the coordinator to merge with `braid accept <id> --head <sha> --review <link> --merge --programme`. Otherwise it forwards the handover to the user, as before.
  - **`Autonomy: …` (item 8).** On a switch to `merge: all`, the PM takes back each still-open handover of its plan's braids that it forwarded (a fast-lane fix has no plan row, so `--programme` would refuse it): it runs its live check if not done yet, records `braid answer <handle> --from pm --reason "…"`, then has the PR merged as Pass says. On a switch away from `merge: all`, it forwards the handovers still with it.
  - **The digest** names the programme's preset and its until-time, always lists PRs not fully checked, and lists ready-to-merge PRs only without `merge: all`.
- **braid skill, "Launched by a PM".** The PM's go merges into `main` only through `braid accept … --merge --programme` (the user's recorded request, checked); otherwise only the user's own answer does. Whatever the braid's `merge:` says, a story or final PR goes `--to pm` and into `main` only on the PM's go.
- **braid skill, `references/autonomy.md` ("Merging").** One added line: under a PM, a story's or final PR into `main` is never the coordinator's to merge; `--merge --preset` refuses it and it is handed over `--to pm`.
- **CLI (absorbed in fix round 1):**
  - `braid programme autonomy <slug>`, run without a preset, prints its two lines, then `Text from:`, `Base: origin/main` and the full text of the preset in force now. The text is read as `origin/main` has it, as last fetched (the checkout's without that ref), and a project file replaces a shipped one, as `braid autonomy` and `accept --programme` read it (`src/commands/programme.ts`, `printed`; `baseTree` in `src/braids/autonomy.ts`).
  - `braid accept --merge --preset` refuses a PR into `main` of a braid that is a row (not dropped) of a programme that is not stopped or done (a plan with the older `state: held` counts), naming `--programme`. It looks the programme up the same way `--programme` does: `programmesHolding`, extracted in `src/commands/done.ts`, fetches `pm/*` with `--prune` and calls 0173/A's `programmeOf`. Strands still merge by the braid's own preset.
- **`AGENTS.md`.** One sentence on the hard limit about merges into `main` (decision 3). Nothing else changed.
- **BRAID.md template** (`.agents/skills/braid/assets/braid-md.md`): `checks: [<the check names that must be green>]` in place of `checks: []`.

Why: the braid's decisions 2 and 3 (soft-lantern-dsag), curly-helmet-fb2n point 3, and its "Already decided" (the PM passes on a handover that is now mergeable by the PM). Fix round 1 answers the review of d04bae5: the PM couldn't read the table it decides by; `--preset` was a second way into `main` under a PM; some docs had become untrue; the upgrade impact was missing; and forwarded handovers stayed with the user after a switch to `free`.

Docs checked (BRAID.md `docs`):
- Updated:
  - `README.md` (the PM's step 4: merges into `main` by the programme's autonomy).
  - `docs/getting-started.md` (the `braid-pm` paragraph: decides and asks by the programme's preset, merges under `merge: all`, braids on their own preset with the `PM-run` line).
  - `docs/cli.md` (`programme autonomy` prints the preset text; the `accept --preset` refusal into `main` under a PM).
  - `docs/autonomy.md` (the two layers; the CLI section's `--preset` refusal and the printed text).
  - `docs/braids-format.md` (`accept --preset` refusal).
  - `docs/decisions.md` (D0173.3, with the CLI parts and the take-back; D82 marked superseded in part by D0173.3, not rewritten).
  - The CLI help in `src/cli.ts` (`programme autonomy` and `accept`).
- Unchanged:
  - `docs/board.md` (the card control and the `Autonomy:` message belong to 0173/B).
  - `docs/roadmap.md`, `docs/development.md` and `docs/npm-distribution.md` (nothing in this strand concerns them).

Commands the skills name, each checked against `node dist/cli.js --help` at this branch:
- `programme autonomy <slug> [<preset>|none [--until <iso|16:30|2h> [--then <preset>]] [--by user|pm]]`
- `accept <id> [--head <sha>] [--merge [--preset|--programme]]`: the help line's flags are `--head --log --merge --preset --programme --review`; `--thread` is parsed in `src/commands/done.ts`, as the skill's `--preset` merge already uses it.
- `forward <name>|<id>`
- `answer <name|code>|<id>|pm/<slug> [...] [--from user|pm|coordinator] [--reason <text>]` (its usage line in `src/commands/requests.ts`)

Anything open: older PM-run braids keep their long `PM-run` line and their `free` preset, as the brief says; only new launches use the short line. `--merge --preset` into `main` for a programme's braid now fetches `pm/*` once before its other checks.

For later items: 0173/D and the PM's client notice should carry the upgrade line below.

Needs the user: none. These skill and `AGENTS.md` changes are the ones the user asked for in decision 3, and the user merges the final PR.

## Impact

- components:
  - The `braid-pm` skill: asks and merges by the programme's preset, launches without `--autonomy`, the short `PM-run` line, `Autonomy:` taking back forwarded handovers.
  - The `braid` skill: "Launched by a PM", and `references/autonomy.md` "Merging".
  - The CLI: `braid programme autonomy` prints the preset text; `braid accept --merge --preset` refuses into `main` for a running programme's braid.
  - Searches for other readers and writers:
    - `rg autonomyLines` gives `programme.ts` only; the set path's output is unchanged.
    - `rg "presetAllows|programmesHolding"` gives `done.ts` only.
    - `rg "PM-run"` in src gives the parsers of `PM-run (thread <id>)` (`src/commands/requests.ts:69`), which the short line keeps.
- upgrade: in other projects, PM-run braids launched from now on run on the project default (`careful` when `BRAID.md` names none: `merge: none`, `continue: no`, every case asked). A programme with no `autonomy:` runs on that default too. So the PM forwards nearly every decision and every merge into `main` until the user sets the programme's autonomy (`braid programme autonomy <slug> free --until …`) or the project's default. Before, the PM set `free` on every braid and merged into `main` unless `AGENTS.md` kept it the user's. A braid on its own `free` can no longer merge into `main` with `--preset` while it is a programme's row. The closing docs strand (0173/D) and the PM's client notice say so.
- docs: README, getting-started, cli, autonomy, braids-format, decisions (D0173.3, D82 marked), the CLI help, `AGENTS.md`, the BRAID.md template.
- client communication: running PMs need to hear, after the final merge into `main`:
  - they read `braid programme autonomy`, which now prints the preset;
  - they launch braids without `--autonomy free`, using the short `PM-run` line;
  - they merge into `main` only via `--programme` under `merge: all`;
  - they take back forwarded handovers on a switch to `merge: all`.

## Verified

- Neither skill got longer. `wc -w` at the strand's base (acd621d7) and now: braid-pm 4875 → 4872, braid 8356 → 8355. `references/autonomy.md` grows from 865 to 904 words: the one "Merging" line the fix round asked for.
- `AGENTS.md`: `git diff acd621d7 -- AGENTS.md` shows the one changed line (the added sentence).
- Each command named exists with those flags: `node dist/cli.js --help`, above.
- `programme autonomy` prints the preset text, and a project file on `origin/main` replaces the shipped one, while a checkout-only file doesn't count until it is on `origin/main`. Tests in `test/programme-autonomy.test.ts`: "braid programme autonomy prints the preset in force as origin/main has it…", plus the updated print checks in "sets and prints…".
- `--merge --preset` into `main` is refused for a running programme's row and names `--programme`; a strand still merges by preset; a dropped row merges again by preset. Test "under a PM, accept --merge --preset into main is refused…". With the refusal turned off it fails (log, `Measured:`).
- The PM takes back a forwarded handover with `braid answer --from pm`, and accept then merges. Test "the PM takes back a handover it forwarded…" in `test/requests-awaited.test.ts` (log, `Found:`).
- The worker gate: the picker suggested every test (`src/cli.ts`, shared). I ran `npm run verify -- -Tests` on `programme-autonomy, requests-awaited, done, done-merge, autonomy, cli, startup-modules, process-budget, facts, pm-requests, programmes`:
  - Result: typecheck, build and docs-gate passed; `ℹ tests 152`, `ℹ pass 152`, `ℹ fail 0`, exit 0, in 241 s.
  - Chosen: the changed modules' tests (programme, done, autonomy, requests), the CLI help and startup tests, the process budget (accept now fetches `pm/*` for `--preset` into `main`), and facts (skills and `AGENTS.md` are process facts).
  - Dropped: the board, launch and trace tests (they don't use the changed functions).
  - First round: docs-only gate, exit 0; `test/facts.test.ts` 17/17.
- Re-check suggestions (8e7dbe3): the gate on `programme-autonomy, done, done-merge, process-budget` gave `ℹ tests 66`, `ℹ pass 66`, `ℹ fail 0`, exit 0, in 382 s. The `--preset` test has a new line for a plan with `state: held`.
- `braid check`: `braids OK: 166 braids, 311 strands`.

## Assumed or not checked

- not checked: no live PM run under the new text. The PM acting on `merge: all` end to end is 0173/B's live run and the braid's final check.
- inferred: the board's `Autonomy: …` message text starts with `Autonomy:`, as the brief names it; 0173/B builds it.
- inferred: the Ubuntu CI passes the new tests; only Windows ran locally. They use no time zone or path separators beyond what 0173/A's tests do.
