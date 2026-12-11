## What changed

- Strand letters now run `A` to `Z`, then `AA` to `ZZ`. `braid strand new` continues after `Z` with `AA`, after `AZ` with `BA`, and refuses only after `ZZ`.
- New `src/braids/letters.ts` holds the order (`compareLetters`: shorter first, then alphabetical) and `letterAfter`; `nextLetter` and the strand run order use it.
- Every strand pattern accepts one or two capital letters: the strand id, folder and branch patterns, the worktree folder, thread titles, `braid clean`, `done`, `facts`, `start`, `inbox`, `requests`, the id normaliser, the trace and usage readers and the board's id highlighter. Three letters are still refused.
- Demo data: braid 0007 (Sample import) has a strand `AA`; item ids sort through `compareIds` in the notify merge push, `braid times`, the programme card and the "blocks" list of a request.
- Docs: the workflow reference (strand naming), `docs/braids-format.md`, `docs/cli.md` and decision D0151.1 with the user's words.

## Verified

- Board: `braid board --demo` shows `0007/AA · Import notes` after `0007/C`, the card at 0/4, and the request line "blocks 0007/A, 0007/B, 0007/C, 0007/AA": ![demo board with a two-letter strand](board-aa-strand.png)
- `braid start 0001/AA --no-worktree --force` makes `braid/0001/AA-first` (test in `test/strand-letters.test.ts`). `braid accept` on AA is not tested: it needs a merged PR.
- Gate `npm run verify`: 1467 tests, the only 2 failures (demo card counts in test/lanes.test.ts) fixed and rerun green; CI runs the whole gate on the final head.
- `nextLetter` / `braid strand new`: `test/strand-letters.test.ts`: Z gives AA, AZ gives BA, ZZ refuses with "no strand letters left in 0001 (ZZ used)"; `letterAfter` Y→Z, Z→AA, AZ→BA, ZY→ZZ, ZZ→null.
- Patterns: the same file checks strand id, folder, branch and worktree folder for A, Z, AA, ZZ and refuses AAA.
- A fixture braid with strands Y, Z and AA: `braid check` passes and `braid list` shows Y, Z, AA in that order; `braid view 0001/AA` and `braid status` work.

## Assumed or not checked

- inferred: three-letter and lower-case ids in thread titles of old sessions are unaffected (the patterns are only wider).

## Impact

- components: strand ids, folders, branches and worktree folders may now have two letters; the board's id highlighter matches them.
- docs: the workflow reference, braids-format, cli and decisions describe the letters.
- upgrade: one-letter ids, folders and branches match exactly as before; no migration.

For later items: a demo-board strand with a two-letter letter, to show the card.

Needs the user: none
