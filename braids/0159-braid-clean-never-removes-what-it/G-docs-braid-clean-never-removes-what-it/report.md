# 0159/G: Docs for braid clean

## What changed

The docs describe `braid clean` as it is after 0159. No behaviour changed; the only code change is the text of the `clean` help line.

- `docs/cli.md`: the `braid clean` row was one unreadable paragraph (with a doubled word and a garbled clause). It is now a short row and a `## braid clean` section: what it removes, a table of what it never removes and why, the cleanup request (with the `busy, retry later` reasons and the scrub's cut of an unquoted path to the line end), speed and progress.
- `docs/decisions.md`: D0159.5 (the keep rules 0159 added and why) and D0159.6 (the speed aim the user set, and the two check cuts that were reverted). Amended D0085.1 (submodule tags), D0085.2 (a folder T3 lists for a thread is kept), D0154.1 (the lock in a dry run) and D0158.1 (the scrub's known gaps the user accepted), D0085.3 (planning and PM worktrees in the cleanup request).
- `README.md`, `docs/braids-format.md`, `docs/board.md`, `docs/roadmap.md`, `docs/development.md`, the `clean` line of the CLI help (`src/cli.ts`): brought up to date.

What the docs now say clean does not guarantee: an idle thread's finished item or planning worktree can be removed, and with T3 unreadable the worktree of a merged item or planning branch is removed even if a thread runs there. That is how the code behaves; changing it is under "For later items".

## Speed

The docs give what was measured (tens of seconds for `braid clean <id>` with nine worktrees, about 2 minutes or more for the whole project, on a loaded machine) and say "a few seconds" is not done. The speed box of 0159 stays open.

## Docs checked

| Doc | Result |
| --- | --- |
| README.md | updated |
| docs/cli.md | updated |
| CLI help (`src/cli.ts`) | updated (the `clean` line) |
| docs/decisions.md | updated |
| docs/braids-format.md | updated |
| docs/roadmap.md | updated |
| docs/development.md | updated (one world is the whole-project run's) |
| docs/getting-started.md | unchanged: its only mention is about shared caches |
| docs/board.md | updated: the cleanup request also covers finished planning and PM worktrees |
| docs/autonomy.md, docs/npm-distribution.md | unchanged: nothing about clean is made untrue |

## Open

- Test pick: `npm run verify -- -List` said every test, because `src/cli.ts` is a shared file. Only a help string changed, so I ran the three test files that read the help or usage text (`cli`, `quiet-warnings`, `request-gaps`) and dropped the rest; CI runs the full suite.

For later items:
- `braid clean` removes a merged item's or planning branch's worktree that an idle thread has as its checkout, and, with T3 unreadable, one with a running thread (the item loop and `plans()` in `src/commands/clean.ts` check only running threads). The goal says to keep what belongs to another thread; consider applying the listed-folder check there too and keeping such folders when T3 can't be read.

Needs the user: none

## Impact

- components: the `braid` CLI: the `clean` line of `braid --help` has new text.
- docs: `docs/cli.md` (new `## braid clean` section), `docs/decisions.md` (D0159.5, D0159.6, amendments), `README.md`, `docs/braids-format.md`, `docs/board.md`, `docs/roadmap.md`, `docs/development.md`.

## Verified

- Gate: `npm run verify -- -Tests test/cli.test.ts,test/quiet-warnings.test.ts,test/request-gaps.test.ts`: exit 0, `docs-gate: passed`, `ℹ tests 17`, `ℹ pass 17`, `ℹ fail 0`, `ℹ skipped 0`.
- `braid check`: braids OK.

## Assumed or not checked

- inferred: the keep rules in the docs are read from the strands' reports and `src/commands/clean.ts` and `src/braids/remove-worktree.ts`; `clean` was not run for this item.
- inferred: the timing figures are the strands' (0159/F, H and I, everix, loaded machine); not measured again.
