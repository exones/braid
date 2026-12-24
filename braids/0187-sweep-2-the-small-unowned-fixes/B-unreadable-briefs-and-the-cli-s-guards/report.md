# 0187/B: Unreadable briefs and the CLI's guards

## What changed

All 12 leftovers triage.md assigns to 0187/B are fixed in this PR (commits `fix: unreadable briefs and the CLI's guards` and `test: brb5 …`), except the optional strand-new deps/order half of tegb.

- **im93**: `braid list --open` shows an unreadable braid or strand as `unreadable` with its reason, not Planned.
- **pvku**: `notReady` refuses a strand whose brief can't be read, so `braid next` never offers it.
- **1pd1**: the unreadable warning says which tree it read (`read from the working tree:` or the branch). The reason already lists the allowed status values.
- **ol1a**: tests for the strand-level "no branch copy replaces a stand-in" filter and for a non-FormatError still failing the read.
- **75r8**: the GitHub read cache no longer creates `.braid` (`store(..., create=false)`).
- **5cyq**: `braid drop` without `--force` is refused when GitHub or T3 can't be read, naming the source. `drop` now reads T3 with the slow limit, as `start`, `next` and `accept` do.
- **bzvy**: a PR URL of this repository is checked against `--item` (and the launch/pr-wait item check); another repository's URL is used as given.
- **22hu, 9qef**: the size line reads "1,200 lines" as 1200 and "about 1,050 lines" as 1050.
- **ixzl**: `0108` (also `#0108`) given as a PR number is refused with a `--item` hint; a head branch gone after a merge is named plainly.
- **brb5**: `braid start` run inside a worktree already on the item branch says "already started" and records the start.
- **tegb**: `braid <command> [<subcommand>] --help` prints that command's help lines and exits 0 (every command, `pr wait` too). The strand-new deps/order half is not done: it needs a design (which flags a strand takes at creation) and stays a leftover for a later item.

| id | where |
| --- | --- |
| im93, pvku, 1pd1, ol1a | `src/commands/braids.ts`, `coordinate.ts`, `src/braids/store.ts`, `branches.ts`; `test/board-unreadable.test.ts` |
| 75r8 | `src/board/ghcache.ts`; `test/github-cache.test.ts` |
| 5cyq | `src/commands/moves.ts`, `coordinate.ts`; `test/stored-statuses.test.ts` |
| bzvy, ixzl, 22hu, 9qef | `src/commands/pr-ref.ts`, `facts.ts`, `launch.ts`, `pr-wait.ts`; `test/facts.test.ts` |
| brb5 | `src/commands/start.ts`; `test/start.test.ts` |
| tegb | `src/cli.ts`; `test/cli.test.ts` |

## Docs

docs/cli.md updated (drop guard, list --open, next, facts, `--help`). README, getting-started, board, autonomy, decisions, braids-format, roadmap, development, npm-distribution: unchanged, nothing there states these behaviours.

## Verified

- Red on old code, green on new (`git checkout 6c94e266 -- src`, build, run): `board-unreadable` (im93/pvku, 1pd1: 2 fail), `facts` (expectedSize, ixzl, bzvy: 3 fail), `cli` (tegb: 1 fail), `github-cache` (75r8: 1 fail), `stored-statuses` (5cyq: 1 fail), `start` (brb5: 1 fail, with the checkout made outside start's folder). The two ol1a tests pin existing behaviour and pass on both.
- The gate: `npm run verify -- -Tests <16 files>` exit 0: 173 tests, 173 pass, 0 fail (about 5 minutes).
- Test picker: it suggested every test because `src/cli.ts` is shared. I ran an explicit set: the files I changed plus pr-wait, launch, clean-unreadable, quiet-warnings, unreadable-other-items, branch-only, stale-gone, done, done-accept-t3 and accepted-prs (they reach the warning, pr-ref, notReady and the cache). Full suite left to CI.
- github-cache tests now make `.braid` in their fixture first, since the cache no longer does.

## Assumed or not checked

- tegb: only the lines of the help starting with `  <command> ` print; a wrapped continuation line of a command's help isn't shown (as for `launch` and `board` before).
- 5cyq: a live slow T3 wasn't tried; the fake T3 failing stands for it.

## Impact

- components: `braid drop` now reads T3 with the slow limit and refuses when a source is down (use `--force`); `braid list --open` and `braid next` change for unreadable items; every command accepts `--help`.
- data: no data written or migrated; the GitHub cache file is no longer the first thing to create `.braid`.
- docs: docs/cli.md.
- client communication: the unreadable warning's text changed (`read from …`).

For later items: tegb's strand-new deps/order half; `braid drop`'s refusal and the board's drop action share nothing yet (not checked).

## Needs the user

none
