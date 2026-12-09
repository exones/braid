# 0124/B: Skills: impact per strand, summed in the braid's boxes

The braid skills now carry the goal's rules 1 to 7. Each rule is stated once, in the skill of the role that applies it, and the other skills point to it. The six files grow by 386 words in all.

Each rule and where it lives:

1. A report names its impact by area, or says `no impact outside its own code`: braid-worker, Deliver step 0, the `## Impact` clause. The template's `## Impact` line shows the form and points to braid-worker.
2. A shared change gets a search for every other reader and writer: braid-worker, "Shared changes" (Work), which replaces the old **Impact** bullet. The reviewer repeats the search independently: braid-reviewer, the depth paragraph under Check, and a missed reader or writer is on the Blocking bar. The coordinator names the shared piece in the review focus: braid, "Accept and hand over" step 1.
3. A data change needs care before real data: braid-worker, "Data changes" (Work).
4. The braid adds the impacts up in its boxes:
   - braid "Plan" step 5 has an "Impact estimate" bullet, and step 6's plan request includes it.
   - braid "After the merge" step 4 has **Impacts**: the strand's new impacts become boxes or extend a closing strand, logged as `Decided:`, and the closing strands work from those boxes.
   - braid "Finish" step 2 has the goal report's `## Impact` total.
5. Impact boxes are routine:
   - It is stated in braid "After the merge" step 4.
   - stop-cases' `scope` row excepts an impact box and points there.
   - braid-pm's `PM-run` line excepts impact boxes ("which the PM decides"), and "Answering coordinators" lists an impact box as cheap to reverse.
6. The reviewer checks the total on a final PR or a story's PR: braid-reviewer, "The total" in the list. An impact neither handled nor owned is on the Blocking bar.
7. The areas belong to the project: braid-worker, Deliver step 0. It reads `## Impact areas` in `AGENTS.md`, else the default list.

`braid check` (0124/A) checks only strand and story reports for `## Impact`. The coordinator's Finish step asks for the braid's total in the goal's own report, and nothing in the skills claims `braid check` enforces it there.

Docs checked:
- `docs/autonomy.md` is now incomplete but left unchanged. It says a changed Completion box goes to the user (the `careful` and `steady` descriptions), and that no longer holds for impact boxes. The docs and the presets are out of scope here; it is listed for 0124/C below.
- Unchanged and still true: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/braids-format.md` (it describes only the check, not the section's contents), `docs/decisions.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` and the CLI help.

Main's skill already finds a second reader: its `rg` rule for callers and importers led both subagents on main's text to the cleanup script. So this change gains a structured record, not the search itself. That record is the impact by area, the search listed with its hits under `## Impact`, and the data-change steps. Completion box 2's proof now names that as the known bad case. Main's worker wrote none of the three into its report (run/skill-proof.md); the branch's worker wrote all three. This follows the PM's decision on the box (friendly-lamp-m8j5, option A).

Decisions: Completion box 2's proof was reworded, and the box ticked on the evidence in run/skill-proof.md. This was the PM's decision (friendly-lamp-m8j5, A), relayed by the coordinator.
For later items: for 0124/C, three points.
- `docs/autonomy.md`'s `careful` and `steady` descriptions ("a change to the goal or a Completion box goes to you") need the impact-box exception.
- The shipped presets' `scope` row (`src/braids/presets.ts`, out of scope here) still says "the goal or a Completion box changes". The stop cases' exception is what makes impact boxes routine; the docs could say so.
- Braids planned before this change keep the old `PM-run` line in their `## Autonomy`, this braid's included. The skills' "After the merge" step still makes impact boxes routine for them.
Needs the user: process: the braid skills and the PM's `PM-run` line change (the preset asks at the final PR).

## Impact

- affected components: the braid skills (`braid`, `braid-worker`, `braid-reviewer`, `braid-pm`, the brief template and the stop cases). Every project that installs them through `scripts/Install-Skills.ps1` gets them, and coordinators, workers, reviewers and PMs follow the new rules from their next skill read. Searched `rg "any change to the goal|users outside the item|\*\*Impact|PM-run" test src scripts`. No code or test reads the changed sentences: the hits in `test/` are board and request tests about `PM-run` threads, not the line's text.
- docs: `docs/autonomy.md`'s scope descriptions now miss the impact-box exception (left for 0124/C, see above).

## Verified

- Word growth: `wc -w` before 18365, after 18751, +386 across the six files.
  - braid/SKILL.md 7853 to 8002.
  - assets/brief.md 1437 to 1450.
  - references/stop-cases.md 503 to 513.
  - braid-worker 3070 to 3197.
  - braid-reviewer 1433 to 1510.
  - braid-pm 4069 to 4079.
- A worker and a reviewer on the branch's skill write the impact and run the search. With the branch's skill, the worker writes `## Impact` by area, with the search and its hits, and gives the data-change steps. Main's worker (the known bad case) writes none of these. Both reviewers found the missed reader and made it blocking. Evidence: [run/skill-proof.md](run/skill-proof.md) and the `Measured:` entry of 2026-12-06.
- Gate: `npm run verify` exit 0 in 12 s. `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1987`. The picker printed `select-tests: no tests, typecheck or build: only docs changed` for 10 changed files (`npm run verify -- -List` gave the same). I added no tests: no test or code reads the changed skill text (see `## Impact`).
- `braid check`: `braids OK: 133 braids, 265 strands`.

## Assumed or not checked

- not checked: the full test suite locally; CI runs it.
