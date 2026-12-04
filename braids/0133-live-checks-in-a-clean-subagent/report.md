## What changed

braid-pm "Checking the result live" gains a bullet "Every check is a clean checker": the first check and every re-check is a new `delegate_task` with only its task, never a `t3_thread_send` to an earlier checker (it would carry its old verdict and context). A re-check's task names what changed since the checked head and the earlier failures still open, as a numbered list, not the earlier checker's reasoning.

Decision `D0133.1` is in `docs/decisions.md` with its dated line (2026-12-04, user) in `docs/decisions-history.md`.

Docs: only the decision record was affected. Cause: a continued checker is anchored and re-reads a large context.

## Verified

- Docs gate and quick gate: `npm run verify` exit 0; `docs-gate: passed ...`, `select-tests: no tests, typecheck or build: only docs changed` (the picker's suggestion; nothing added or dropped).
- `braid check`: `braids OK: 125 braids, 235 strands`.

## Assumed or not checked

none

## Impact

none (braid-pm skill text and the decision record only).

For later items: none.
Needs the user: none. The PR changes a skill, so the user merges it.
