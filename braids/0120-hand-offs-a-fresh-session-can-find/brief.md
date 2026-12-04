---
id: '0120'
title: "Hand-offs a fresh session can find"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A coordinator's fresh session, started on the main checkout after a context reset, finds and reads its hand-off from the message alone, and `braid next` and `braid title` work for a braid whose folder exists only on its braid branch. For the PM and every coordinator that resets its context. Fast lane (`fast`).

Expected size: about 150 lines in 6 to 8 files.

## Start here

- `.agents/skills/braid/references/handoff.md`: the report line to the PM (`hand-off written at <commit> (<n> <title>)`) and the fresh-session message (`read braids/<n>/handoffs/<file>`). The file is committed only on the braid branch, so the path doesn't resolve on the main checkout where coordinator threads sit; on 2026-12-03 every fresh session had to find it with `git show origin/<braid branch>:<path>`.
- `.agents/skills/braid-pm/SKILL.md` "Context resets" quotes the report line; `.agents/skills/braid/references/resuming.md` reads "the newest file in `braids/<number>/handoffs/`".
- `src/commands/braids.ts`: `viewItem` resolves the braid with `live(root, loadKnownBraids(root, number), gh)` (it prints `read from: <branch>`); `titleCommand` uses `loadBraids(root)`, the working tree only, hence `error: no item 0119` on main for a branch-only braid (measured below).
- `src/commands/coordinate.ts`: `nextCommand` and `statusCommand` share `read()` (`loadLiveBraids`, GitHub, T3, signals, plans).

## Cause (as measured by the coordinator, 2026-12-03, on a checkout of `main` at c66cdb7f after a fetch)

- `braid title 0119 --role coordinator`: exit 1 in 1 s, `error: no item 0119` (0119 (Skills are self-contained) lives only on its braid branch). Cause: `titleCommand` reads the working tree only.
- `braid next 0119`: exit 0 in 31 s, but prints `none: all strands of 0119 are done` for a story (no strands) that is In Progress with an open PR: wrong output for a story.
- `braid next 0104` (Fast fixes and bounded threads, a goal on its braid branch): exit 0 in 33 s, `0104/C …`; `braid status 0104`: 31 s. The hang past 2 minutes that five sessions saw on the main checkout (0085, 0088, 0089, 0093, 0104) did **not** reproduce here. `inferred:` it is in `read()`'s GitHub/T3/signals reads, which `status` shares and which already take ~30 s; possibly a read that waits on something on the main checkout (a lock, a long git call over many refs, T3 under load). The worker reproduces it first (test repo with the braid folder only on its braid branch, and the main checkout itself), measures where the time goes per phase, and fixes the cause it finds; if it can't reproduce it, it says so and bounds the slow phase so `braid next` can't wait without limit.

## Change

- `src/commands/braids.ts`: `titleCommand` resolves the item the way `viewItem` does (live, from the braid number's branches and the working tree).
- `src/commands/coordinate.ts`: `nextCommand` for a story says what it is (for example `none: 0119 is a story (no strands)`, with its state), and whatever the hang turns out to be is fixed or bounded.
- New command `braid handoff <n>` (decided below): prints the newest hand-off file of braid `<n>` from wherever the braid lives (the same live resolution as `braid view`), with a first line naming the branch and path it read from. `braid handoff <n> --list` is not needed.
- `handoff.md`: the report line becomes `hand-off written at <commit> on <braid branch> (<n> <title>): <file>`; the fresh-session message says `run braid handoff <n>` instead of `read braids/<n>/handoffs/<file>`, naming the file it should print. Change lines, don't add sections. The PM's own message already says to check out `pm/<slug>` in a worktree; leave it unless its wording has the same problem.
- `braid-pm/SKILL.md` "Context resets": the quoted report line, to match. `resuming.md`: the hand-off line points at `braid handoff <number>`.
- Tests: `braid title` on a branch-only braid; `braid next` on a branch-only story and a branch-only goal, each with a test timeout (for example 60 s) so a hang fails the test instead of the suite; `braid handoff` picks the newest file from the braid branch.
- `docs/cli.md`: rows for `braid handoff`, `braid title` and `braid next` as changed; the CLI help text (`src/cli.ts`).
- `docs/decisions.md`: one line for the new command.

## Already decided

- `braid handoff <n>` is the fix for item 1 (the coordinator's call): the message then works on any checkout, and the PM's message doesn't need to know branch names.
- Skill text stays inside the rule F13 (0119, Skills are self-contained, on `braid/0119-skills-are-self-contained`) adds: skill files link only inside the installed skills (`.agents/skills/…`), never to `docs/` or `src/`. If 0119 merges first, merge `main` and resolve, keeping both.
- Don't touch the worker pre-PR self-check (#456, postponed).
- This PR changes skills: the user merges it.

## Out of scope

- How the PM sends the fresh session, and the PM's hand-off location.
- Making `braid status` faster beyond what the hang fix needs.

## Completion

- [x] `braid title <n> --role <role>` works for a braid whose folder exists only on its braid branch
  Proof: a new test in a temporary repo with the braid folder only on `braid/<n>-<slug>` fails before the change (`no item`) and passes after.
- [x] `braid next <n>` finishes for a branch-only story and a branch-only goal, and says the right thing for a story
  Proof: new tests with a timeout on each; the hang's cause measured (per-phase timings, before and after, in report.md's Verified) or, if it doesn't reproduce, said so under Assumed or not checked with the bound added.
- [x] `braid handoff <n>` prints the newest hand-off of a branch-only braid from the main checkout
  Proof: a new test with two hand-off files on the braid branch and none in the working tree prints the newer one and its branch; a run of the built CLI on this checkout for a braid with a hand-off (or the test's repo) in the log.
- [x] A fresh session can read its hand-off from the message alone on the main checkout
  Proof: handoff.md's fresh-session message names only `braid handoff <n>` and the file name; the report shows the message text and the command's output for it.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` passes.
- [x] The targeted tests pass (CI runs the full gate)
  Proof: the targeted test commands and their counts in report.md's Verified section; CI green on the PR head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
