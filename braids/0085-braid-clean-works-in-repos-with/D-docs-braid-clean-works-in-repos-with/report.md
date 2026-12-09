## What changed

The docs now say, as a whole, what braid 0085 built. Strands A to C had already updated `docs/cli.md`, `docs/board.md`, `docs/braids-format.md` and D0085.1 to D0085.3; D checked them together and closed these gaps:

- `docs/cli.md`, `docs/braids-format.md`: removing unrecorded `t3-*` checkouts needs braid's T3 sign-in (`braid t3 login`); signed out or `access: cli` keeps them all. The cleanup request names folders by their own name and item, never a local path. A duplicated sentence in braids-format.md was removed.
- `docs/getting-started.md`: clean with and without a number, submodules, t3 checkouts, the cleanup request.
- `README.md`: one bullet on what `braid clean` does now.
- `docs/roadmap.md`: braid 0085 listed as built.

## Why

A reader should find in one place: clean with and without a number, the merged check (`origin/<base>`, squash via the PR head), the kept reasons with one line per worktree, the unrecorded `t3-*` conditions (an idle thread's checkout goes once pushed, merged and clean), and the one cleanup request per project.

## Docs checked

- Updated: README.md, docs/cli.md, docs/braids-format.md, docs/getting-started.md, docs/roadmap.md.
- Unchanged (already true from A to C): docs/board.md, docs/decisions.md (D0085.1 to D0085.3).
- Unchanged (not affected): docs/autonomy.md, docs/development.md, docs/npm-distribution.md, docs/decisions-history.md.
- Help text (`src/cli.ts` clean line): unchanged; it already covers merged, the sweep and kept lines. No code changes in this item.

## Verified

- Gate: `npm run verify` exit 0, docs-gate passed (text=2088), no tests selected (only docs changed).

## Assumed or not checked

none

## Impact

- docs: the clean entries in the CLI reference, format doc, getting started, README and roadmap.

For later items: none
Needs the user: none
