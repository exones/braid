---
id: '0104/I'
title: "Rename the fast-lane role to sprinter"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 90
---

## Goal

The fast lane's role is named `sprinter`, not `fix`: roles are nouns (coordinator, worker, reviewer). The user decided it before merging #480 (answer to funny-acorn-oc4y, through the PM). The lane keeps its name "fast lane" in prose. Added by the user (through the PM, relayed by the coordinator, 2026-12-04): the item label becomes `sprinter` too, instead of `fast`.

Expected size: about 150 lines in 15 to 20 files (mostly renames).

## Start here

- `rg -n "role.{0,3}fix|\"fix\"|'fix'|models\.fix|--role fix|fix coordinator" --glob '!braids/**' --glob '!epics/**'`: the hits outside `braids/` and `epics/` (src/commands/launch.ts, src/braids/reviews.ts, src/board/t3.ts, src/commands/clean.ts, src/commands/requests.ts, src/cli.ts, test/launch.test.ts, test/board-fix-coordinator.test.ts, docs/cli.md, docs/board.md, docs/decisions.md, docs/roadmap.md) and the skills: `.agents/skills/braid/references/fast-lane.md`, braid-pm "Fast lane", the braid skill and the `BRAID.md` template (`.agents/skills/braid/assets/braid-md.md`).
- Many other hits of the word "fix" are ordinary English (fix rounds, fix strands): leave those.

## Change

- The `fast` label becomes `sprinter` in code, skills, docs, tests and every brief under `braids/` (found with `rg` over the front matter).
- `braid launch <id> --role sprinter` (launch, the record's role, the cap of 3 in flight per PM, `braid clean`, requests, help text); `models.sprinter` in place of `models.fix` (resolution, `BRAID.md` template, the report's proposed lines, docs).
- The board: a recorded sprinter child shown as the item's coordinator, as the fix child was.
- The thread title: `🏃 <repo> <id> sprinter: <title>` (pick the emoji; say which in the report), through `braid title`/`braid launch`.
- Skills and the fast-lane reference: the role and the "fix coordinator" wording become "sprinter"; docs/cli.md, docs/board.md, docs/roadmap.md, README if it names the role; docs/decisions.md: a short line on D0104.5 (or a new entry) saying the role is `sprinter` and why (roles are nouns; the user, 2026-12-04).
- Tests renamed and updated (`test/board-fix-coordinator.test.ts` may be renamed), and one test that `--role fix` is refused as an unknown role.

## Already decided

- The item label is `sprinter` (relayed from the user): `braid launch --role sprinter` requires `kind:story`, `tier:S` and `sprinter`; a `fast`-labelled item is refused like any unlabelled one, the refusal naming the label needed. The finished items on main labelled `fast` are relabelled `sprinter` in this strand.

- No alias: `fix` never reached `main`, so `--role fix` is simply unknown.
- "Fast lane" stays the lane's name; `fast` stays the item label.
- The valve code (`src/board/valve.ts`) is not touched; if the rename needs it, stop and say so.
- Tier S as the user's change came through the PM, though it edits the skills.

## Out of scope

- Any behaviour change of the fast lane; anything else found becomes a leftover.

## Plan

Rename the role in src and tests (roles.ts adds the title role `sprinter` 🏃), the skills and docs; then the label: launch.ts requires `sprinter`, refusal names it; relabel the 20 briefs with `fast` in their front matter; run the explicit quick gate set.

## Completion

- [x] `braid launch --role sprinter` does what `--role fix` did (model from `models.sprinter`, else the coordinator's; cap of 3; the record; the board; `braid clean`), and `--role fix` is refused as unknown
  Proof: the renamed launch and board tests pass; a new test shows `--role fix` refused; `rg` for the old role names (`--role fix`, `models.fix`, `role: "fix"`, "fix coordinator") outside braids/, epics/ and decisions-history finds none (output in report.md).
- [x] Skills, fast-lane reference, `BRAID.md` template, docs and help say `sprinter`; the decisions record says why; the thread title is `🏃 <repo> <id> sprinter: <title>` or the report names its choice
  Proof: report.md lists each file changed; `braid launch --role sprinter` output shows the title.
- [x] The `fast` label is `sprinter` in code, skills, docs and every brief; launch requires it
  Proof: `rg` over braids/*/brief.md front matter finds no `fast` label; a test that a `fast`-labelled item is refused and a `sprinter` one launches.
- [x] `src/board/valve.ts` is unchanged
  Proof: `git diff --stat` against the braid branch base shows no valve.ts change.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
