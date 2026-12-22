# 0122 report

## What changed

- Reviewer skill: a re-check reviews the delta `git diff <sha> <head commit>`, not the whole PR; it checks each earlier blocking finding, repeats no earlier non-blocking suggestion, and reads beyond the delta only where it touches shared or relied-on code, saying which and why in the Depth line. The blind pass and the report lines stay.
- Coordinator skill: no reviewer for a head with no file changes since the reviewed head (a pure merge); log and handover say so, CI at the new head covers it, and `braid accept` takes `--head <new head>` with the earlier review's link.
- `D0122.1` in `docs/decisions.md`, with its dated line in `docs/decisions-history.md`.

## Why

A re-check cost about a full review (113k vs 101k, 126k vs 127k context) and re-rated the whole PR each round.

## Docs checked (`rg -n -i "re-check" docs`)

- `docs/decisions.md`: updated (D0122.1, Updated date).
- `docs/decisions-history.md`: updated (log line); its other hits are history, unchanged.
- `docs/board.md`, `docs/braids-format.md`: unchanged; their hits are about board re-reads and review thread records, not the review scope.

## Impact

none: wording in two skills and the decisions record; no code.

## Verified

- `braid accept` needs no code change: `src/commands/done.ts:237-238` compares `--head` only with the PR's current head; `--review` is a free string (`done.ts:427`), recorded as given (`done.ts:303`). Read, not run.
- `rg -n "judge the whole PR" .agents/skills`: no output.
- `pwsh -NoProfile -File scripts/Test-DocsGate.ps1`: `docs-gate: passed`.
- `scripts/Test-Pester.ps1 -Path test/pester/Test-DocsGate.Tests.ps1`: `Tests Passed: 19, Failed: 0`.
- `braid check`: `braids OK: 113 braids, 222 strands`.

## Assumed or not checked

- inferred: `braid accept` at a pure-merge head works as read from the code; not run against a live PR.
