---
id: '0078/Q'
title: "Merge main into the braid branch before the docs strand"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 85
---

## Goal

The braid branch has `main` merged in again, every conflict resolved with both sides kept, before the docs strand 0078/I reads the whole braid. `main` moved since 0078/M (397b243): the early ports of 0078/J, K, L, O (and P if #398 has merged), 0082, 0083, 0087 (lighter local gates) and others. A plain `git merge origin/main` conflicts in docs/braids-format.md, docs/cli.md, docs/decisions.md, src/cli.ts, test/cli.test.ts and test/requests.test.ts.

Expected size: conflict resolution only, about 50 to 200 lines in 6 to 8 files.

## Start here

- `git merge origin/main` on this branch, and the conflicted files above.
- The braid's log (`braid view 0078`) for what 0078 changed on its side: 0078/E (src/cli.ts runs `main` only under `import.meta.main`; test/cli.test.ts runs every command in a temporary repository); 0078/F (the requests.json carry-over removed); 0078/C and D (usage lines in src/cli.ts and docs/cli.md); 0078/P (request codes, docs/braids-format.md).
- 0078/H split docs/decisions.md into current rules and docs/decisions-history.md. Main since added D121 to D123 and D-t3-stop, edited D101 and D108 and added dated log lines: new rows and edits go into docs/decisions.md (new rows from other braids keep their ids), log lines into docs/decisions-history.md, and D101's old row under its "Former wording".
- Where main has a port of a 0078 strand (#335, #384, #395, #398), both sides hold the same change; keep one copy.

## Change

- Merge `origin/main` into this branch with a merge commit (no rebase), resolve each conflict keeping both sides' behaviour, and list each in report.md.
- Focused tests for the conflicted files first (test/cli.test.ts, test/requests.test.ts, the docs gate and link check), then the gate once.

## Already decided

- Tier S, before 0078/I (the coordinator, 2026-11-28); 0078/M did the same after 0077.
- 0087 (lighter local gates) changed scripts/Verify.ps1 and test helpers; keep its gate changes and 0078/A and B's Pester suites together.

## Out of scope

- Any change beyond resolving the merge.

## Completion

- [x] `origin/main` at the time of the merge is merged in, every conflict resolved with both sides kept, each listed in report.md
- [x] The decisions split holds: docs/decisions.md current rules only, main's new and edited rows in it, its log lines in docs/decisions-history.md
- [x] The focused tests and the docs gate pass
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open

## Plan

1. `git merge origin/main` (86c6dc5, with #398). Resolve each conflict with both sides kept; word-level merge for the paragraph-per-line docs and sources.
2. docs/decisions.md by row: main's new and edited rows into it, its log lines and the former rows into docs/decisions-history.md.
3. Fix what the auto-merge broke (build, typecheck), run the focused tests and the docs gate, then the gate once.
