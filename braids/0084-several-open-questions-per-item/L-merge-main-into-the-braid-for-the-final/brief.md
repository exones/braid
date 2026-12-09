---
id: '0084/L'
title: "Merge main into the braid for the final PR"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 60
---

## Goal

Bring `main` into the braid branch for the final PR. Since 0084/J, `main` has gained PR #409, which makes the Questions panel 1.5 times as wide (416 px to 624 px); the merge conflicts in `web/src/Questions.tsx` and `docs/board.md` with this braid's phone Requests tab.

Expected size: a merge commit; conflict resolution in 2 files.

## Start here

- `git merge origin/main` on this strand's branch. The conflicts: `web/src/Questions.tsx` (the panel's width class `w-[26rem]` vs main's `w-[39rem]`, and the doc comment; the braid adds the `phone` prop, the Requests tab and hides the header on a phone) and `docs/board.md` "The Questions panel" (416 px vs 624 px; the braid's phone Requests tab and "FYIs" wording vs main's "stacks below the board" and "looks and FYIs").

## Change

- Merge `origin/main` (a merge commit, no rebase). Keep main's width (624 px, `w-[39rem]`) and the braid's phone behaviour (the Requests tab, the `phone` prop, no header on a phone) and its FYI wording; the doc paragraph and the comment say both.
- Check the panel at desktop and 390 px on `braid board --demo` (a free port, no --host; stop it after), and take one screenshot of each into `.braid/artifacts/agento/0084/L-*.png` under your home directory.

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided": it is binding.

## Out of scope

- Anything beyond the merge and its conflicts.

## Plan

Merge `origin/main`; resolve both conflicts as the braid's side with main's width; check 1920 px and 390 px on the demo board; gate.

## Completion

- [x] `origin/main` is merged into the branch; no conflict markers remain
- [x] The panel is 624 px on desktop and the Requests tab on a phone (screenshots)
- [x] The gate command from BRAID.md passes
- [x] report.md written: the conflicts and how each was resolved
