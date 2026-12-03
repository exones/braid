# Report: Worker pre-PR self-check (0117)

## What changed

- `.agents/skills/braid-worker/SKILL.md`: a **Pre-PR self-check** bullet with the user's seven points (line 47), run before opening the PR and before each follow-up push. "Deliver" step 0 and the follow-ups paragraph now run it first; the gate line points to it.
- Replaced lines (old, new):
  - **Impact** bullet (find users with `rg`, compare edge cases, pin with a test, prefer unaffected): removed; its three rules (compare old and new behaviour on the edge cases outside users rely on, with a test that pins it; prefer a change that leaves them unaffected) are folded into point 5, with callers, renames and older versions.
  - **Evidence**, the proof line, the gate line, step 0 and the follow-ups: shortened or pointed to the self-check, keeping `Measured:`/`Found:`, the `Proof:` format, readiness tables and the `## Verified` / `## Assumed or not checked` headings.
  - To pay for the checklist's words, unrelated sentences were tightened without dropping a rule (polling, output and log lines, the stand-up sentence, the `Fixed:` example shortened). Removed on purpose: the `Tried:` log example (the `Fixed:` one still shows the format) and the habit "Trust what you checked…" (generic advice, no rule). Restored after review: "unconfirmed proposals stay in `report.md`", "the gate and the non-regression tests pass" (matches the brief template) and "note it" in the pause habit.
- `.agents/skills/braid-reviewer/SKILL.md`: one line, the worker has run the self-check, the reviewer still checks everything.
- `docs/decisions.md` D0117.1 and `docs/decisions-history.md` decision-log line, with the analysis numbers as the reason.

## Why

169 blocking findings in 80 PRs: two-thirds catchable by the worker; the checks lived in separate places and nothing ran them as one pass.

## Docs checked

- Updated: `docs/decisions.md`, `docs/decisions-history.md`.
- Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md (none names the worker rules that moved).

## Pointers

`rg "braid-worker" .agents/skills docs README.md` hits: braid-pm line 115 (evidence rule, "Work"; Evidence bullet stays in "Work"), braid-reviewer (command output, "Work"; unchanged), braid and brief template ("The log"; unchanged), docs links (whole skill). `rg "Impact"` found no pointer to the removed bullet; `## Impact` in report.md is kept.

## Impact

Every worker in every project reads the skill: the checklist adds one pass before the PR and the removed Impact bullet is now point 5. The reviewer's bar is unchanged. No CLI or code change.

## Verified

- Word count: `wc -w` of the worker skill on `main` (6486d02b) is 2804 here (the brief's first 2790 was measured on the earlier `main` 2f185e4c); on the PR head 2802 (after review round 1), so not longer.
- `braid check`: `braids OK: 107 braids, 222 strands`.
- `pwsh -NoProfile -File scripts/Test-DocsGate.ps1`: exit 0, `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1669`.
- Diff: `git diff main -- .agents docs` shows the checklist, the reviewer line and both decision files.

## Assumed or not checked

- assumed: the full gate (`npm run verify`) was not run on purpose in this fast lane; CI runs it.
- assumed: the 169 findings and percentages are the brief's analysis; I did not redo them.
- Found: braid number 0116 was also taken by an earlier braid (PM context reset as a BRAID.md setting), so `braid view 0116` showed the other one. The coordinator renumbered this braid to 0117 (branch, folder, decision D0117.1).

Needs the user: none.
