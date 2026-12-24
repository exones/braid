# 0100/G: A command with a <name> in BRAID.md is no placeholder

## What changed and why

`braid check`, `braid init` and the "not ready" lines refused any `<…>` in a BRAID.md value, so a command with a part the agent fills in, such as `--filter <name>`, made a correctly set up project fail. `placeholders()` in `src/braids/braid-md.ts` now counts only:

- a value or list item that is nothing but one `<…>` (quotes and a list's brackets aside; in `models`, the part before the `;`);
- a `<…>` text of the packaged template's front matter, left anywhere in a value. The texts are read from the template.

The `<pr>`/`<sha>` exception for `merge-gate` is gone: the rule covers it.

One consequence: a part of a custom placeholder left inside a longer value (`run: npm start -- <port>`) is now accepted, as the brief says.

## Validation

No test ran on this computer (the PM's rule for this item); CI runs the suite. The type check passed.

Tests in `test/init-models.test.ts`:
- the three command lines from the brief are accepted by `braid check` and not listed by `braid init`;
- each placeholder of the packaged template is refused by its key, left alone in the template and inside a command;
- more refused forms (a list item, a quoted value, a model before `; skill`); `run: npm start -- <port>` left the refused lines.

## Docs

- Updated: `docs/cli.md` (`braid check`), `docs/getting-started.md`, `docs/board.md` ("not ready" lines), `docs/decisions.md` (0100), the help text in `src/cli.ts`.
- Unchanged: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none says what counts as a placeholder). The `braid init` row in `docs/cli.md` and the help for `init` stay true.

For later items: none

Needs the user: none

## Impact

- components: `placeholders()`, shared by `braid check`, `braid init`, and through `braidMdProblems` the board's and `braid launch`'s "not ready" lines. They now accept a `<…>` inside a command and still refuse the template's texts. Searched `rg "placeholders\(|braid-md.js" src`: `src/cli.ts`, `src/braids/readiness.ts`, `src/commands/init.ts`.
- install: `braid check` now reads `.agents/skills/braid/assets/braid-md.md` from the package, which already ships it (`package.json` `files`; `scripts/Test-Package.ps1` requires it).
- upgrade: a BRAID.md that passed before still passes. The one exception: a `merge-gate` that is only `<pr>` or `<sha>` is now a placeholder.
- docs: the files under Docs above.

## Verified

- The type check passes: `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0, on the PR's code, after `npm ci --ignore-scripts` in this worktree.

## Assumed or not checked

- assumed: the tests pass; none ran here, CI's `verify` jobs run them.
- inferred: the new accept test fails before the change: the old `PLACEHOLDER` pattern matched a `<…>` anywhere in a value, so `<name>`, `<flow>` and `<port>` were each reported.
