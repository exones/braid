# 0093/C report: the decisions record says what a review blocks on

## What changed

D0093.1 in `docs/decisions.md` (one row) now states the braid-reviewer skill's rule, with its reason. The row still named the older, wider rule, "anywhere in a PR's text or diff"; the review of the final PR #736 found it. No skill, code or test changed.

## The two texts

`.agents/skills/braid-reviewer/SKILL.md`, "Private data":

> Check the PR's text, its commit messages and what its diff adds (not the lines it removes), including logs, reports, `run/` files, hand-offs, mockups and screenshots, for personal or private data of the user, their machine and network: [...] Any hit is blocking

Its "Blocking bar": "personal or private data in the PR's text, commit messages or added lines".

`docs/decisions.md`, D0093.1:

> Personal or private data of the user, their machine or network, or a client, in a PR's text, its commit messages or the lines its diff adds is a Blocking review finding, not in the lines it removes, so that a cleanup can remove such data; braid-reviewer lists the kinds and the other skills point to it.

## Other places

Searched: `rg -n -i "private data|personal|anywhere|text or diff|private.*(block|review)|(block|review).*private" docs README.md`. No other place states the review rule. The other hits are the public-text refusal of the record commands (`docs/cli.md`, `docs/braids-format.md`, D0093.2), which is a different check, and lines about other subjects (`docs/getting-started.md` line 7, D29, D0192.1).

## Docs

- Updated: `docs/decisions.md`.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. The change makes none of them untrue.

## Anything open

Nothing.

For later items: none.

Needs the user: `none`

## Impact

- docs: D0093.1 in the decisions record names what a review blocks on: a PR's text, commit messages and added lines, not removed lines.

## Verified

- Gate `npm run typecheck`: exit code 0 at the content of 5b6bd4e, after `npm ci` in this checkout.
- `braid check`: "braids OK: 183 braids, 361 strands".
- CI at 5b6bd4e (the doc change): `verify (ubuntu-latest)` and `verify (windows-latest)` success, run https://github.com/exones/braid/actions/runs/51441551697. The commit after it changes only `braids/`.
- The rule in both places: the quotes and the search above.

## Assumed or not checked

- No test run on this computer, by the user's order of 2026-12-23; CI ran them.
