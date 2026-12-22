# 0143 report

## Impact

`show` in `mcpRead` (`src/board/t3-mcp.ts`) now returns `model`. Its users: `fixCoordinators` (sprinter as coordinator, `src/board/t3.ts`) and `note`/`Where` readers. Only a sprinter's coordinator model was null on the signed-in path; it now matches the CLI path, so `coordinatorWarning` no longer warns when it matches BRAID.md. Nothing else changes.

## What changed

- The signed-in `show` returns `model` from the listed state, else the read detail.
- Test `a recorded sprinter read signed in carries its provider and model…` in `test/board-t3-mcp.test.ts`: no warning on BRAID.md's model, a warning on another. It failed before the fix (`actual: null, expected: 'claude-opus-5-5'`) and passes after.

Fields compared, CLI `showThread` against the signed-in `show`: status, worktreePath, branch, pending, relationshipToParent, parent, provider, link, activeRun, runStartedAt (all present on both); model (was missing, now filled); error (CLI `top.error`; the signed-in path sets null by design, a failed read is `unread` instead). No other field is missing.

Docs checked (BRAID.md `docs`): README.md, docs/board.md, docs/cli.md, docs/getting-started.md, docs/autonomy.md, docs/decisions.md. None says the model is missing signed in; none affected.

## Verified

- New test fails before, passes after: run above (`node --test test/board-t3-mcp.test.ts`: 8 pass, 0 fail).
- Gate `npm run verify` (39 of 122 test files suggested, none added or dropped): exit 0, `pass 509`, `fail 0`.

## Assumed or not checked

- Not checked against a live T3: the mock gives `model` on listed state as T3's `t3_thread_list` does per the brief.

For later items: none.
Needs the user: none.
