## What changed

- Strand letters now run `A` to `Z`, then `AA` to `ZZ`. `braid strand new` continues after `Z` with `AA`, after `AZ` with `BA`, and refuses only after `ZZ`.
- New `src/braids/letters.ts` holds the order (`compareLetters`: shorter first, then alphabetical) and `letterAfter`; `nextLetter` and the strand run order use it.
- Every strand pattern accepts one or two capital letters: the strand id, folder and branch patterns, the worktree folder, thread titles, `braid clean`, `done`, `facts`, `start`, `inbox`, `requests`, the id normaliser, the trace and usage readers and the board's id highlighter. Three letters are still refused.
- Docs: the workflow reference (strand naming), `docs/braids-format.md`, `docs/cli.md` and decision D0151.1 with the user's words.

## Verified

- Gate `npm run verify`: exit 0, 1465 tests, 1464 pass, 0 fail, 1 skipped (a pre-existing skip).
- `nextLetter` / `braid strand new`: `test/strand-letters.test.ts`: Z gives AA, AZ gives BA, ZZ refuses with "no strand letters left in 0001 (ZZ used)"; `letterAfter` Y→Z, Z→AA, AZ→BA, ZY→ZZ, ZZ→null.
- Patterns: the same file checks strand id, folder, branch and worktree folder for A, Z, AA, ZZ and refuses AAA.
- A fixture braid with strands Y, Z and AA: `braid check` passes and `braid list` shows Y, Z, AA in that order; `braid view 0001/AA` and `braid status` work.

## Assumed or not checked

- The board: no screenshot of an AA card (Completion box left unticked). The board reads strands through the same loader the tests cover and its client id pattern was widened, but I did not see an AA card. A screenshot needs an AA strand in the demo data or a board over a fixture project; running the board here would show the user's real projects, so I did not.
- inferred: three-letter and lower-case ids in thread titles of old sessions are unaffected (the patterns are only wider).

## Impact

- components: strand ids, folders, branches and worktree folders may now have two letters; the board's id highlighter matches them.
- docs: the workflow reference, braids-format, cli and decisions describe the letters.
- upgrade: one-letter ids, folders and branches match exactly as before; no migration.

For later items: a demo-board strand with a two-letter letter, to show the card.

Needs the user: none
