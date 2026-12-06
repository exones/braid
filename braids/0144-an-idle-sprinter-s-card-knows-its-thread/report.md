# 0144 report

## What changed
- `src/board/t3-mcp.ts` (`mcpRead`): a recorded sprinter that is not in the live list, `infos` or `items` is read once with `readThread`; the read is cached in `infos`, so provider, model, link and status are known and it is not read again on later refreshes.
- `src/board/model.ts` (`coordinatorWarning`): no mismatch warning when provider and model are both unknown; a known different model still warns.
- Tests in `test/board-t3-mcp.test.ts`: (a) a finished sprinter is read once, its card has provider, model, link and no warning, a second refresh does not read it; (b) the warning cases. Both failed on the code before the change (checked by stashing `src`).
- Docs checked: `docs/board.md` (sprinter paragraph and the "Each refresh" bullet of "The read over MCP") updated; `docs/cli.md`, `decisions.md`, `roadmap.md` mention sprinters but not this behaviour, unaffected.

## Verified
- Tests (a) and (b) fail without the src change (2 failed, 8 passed) and pass with it (10/10): `node --test test/board-t3-mcp.test.ts`.
- Gate: `npm run verify` exit 0; tests 1371, pass 1370, fail 0, skipped 1.

## Assumed or not checked
- assumed: real signed-in T3 behaviour (an isolated run can't sign in); the PM checks it on the real board after the merge.
- assumed: a sprinter T3 refuses to read (unknown thread) is asked again each refresh, since a failed read leaves no cached info.

## Impact
- `coordinatorWarning` is used by the board model only; behaviour changes only when both fields are null. `mcpRead` adds at most one read per unknown recorded sprinter.

Needs the user: none
