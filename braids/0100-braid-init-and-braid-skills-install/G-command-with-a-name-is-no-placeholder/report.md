# 0100/G: A command with a <name> in BRAID.md is no placeholder

## What changed and why

`braid check`, `braid init` and the "not ready" lines refused any `<…>` in a BRAID.md value, so a command with a part the agent fills in, such as `--filter <name>`, made a correctly set up project fail. `placeholders()` in `src/braids/braid-md.ts` now counts only:

- a value or list item that is nothing but one `<…>` (quotes and a list's brackets aside; in `models`, the part before the `;`);
- a `<…>` text of the packaged template's front matter, left anywhere in a value. The texts are read from the template.

The `<pr>`/`<sha>` exception for `merge-gate` is gone: the rule covers it.

One consequence: a part of a custom placeholder left inside a longer value (`run: npm start -- <port>`) is now accepted, as the brief says.

## Validation

No test ran on this computer (the PM's rule for this item); CI ran the suite, green on the code (aa5883a). The type check passed. The review found nothing blocking (https://github.com/exones/braid/pull/786#issuecomment-8022156861).

Tests in `test/init-models.test.ts`:
- the three command lines from the brief are accepted by `braid check` and not listed by `braid init`;
- each placeholder of the packaged template is refused by its key, left alone in the template and inside a command;
- more refused forms (a list item, a quoted value, a model before `; skill`); `run: npm start -- <port>` left the refused lines.

## Docs

- Updated: `docs/cli.md` (`braid check`), `docs/getting-started.md`, `docs/board.md` ("not ready" lines), `docs/decisions.md` (0100), the help text in `src/cli.ts`.
- Unchanged: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none says what counts as a placeholder). The `braid init` row in `docs/cli.md` and the help for `init` stay true.

For later items: the review's two suggestions, both for a broken install's missing or unreadable BRAID.md template, are captured as leftover 2026-12-24-c8ks (A broken install's missing BRAID.md template is blamed on the project's BRAID.md).

Needs the user: none

## Impact

- components: `placeholders()`, shared by `braid check`, `braid init`, and through `braidMdProblems` the board's and `braid launch`'s "not ready" lines. They now accept a `<…>` inside a command and still refuse the template's texts. Searched `rg "placeholders\(|braid-md.js" src`: `src/cli.ts`, `src/braids/readiness.ts`, `src/commands/init.ts`.
- install: `braid check` now reads `.agents/skills/braid/assets/braid-md.md` from the package, which already ships it (`package.json` `files`; `scripts/Test-Package.ps1` requires it).
- upgrade: a BRAID.md that passed before still passes. The one exception: a `merge-gate` that is only `<pr>` or `<sha>` is now a placeholder.
- docs: the files under Docs above.

## Verified

- The type check passes: `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0, on the PR's code, after `npm ci --ignore-scripts` in this worktree.
- CI is green on aa5883a: `verify (ubuntu-latest)` and `verify (windows-latest)` pass, run https://github.com/exones/braid/actions/runs/51518586931. Test counts: Ubuntu 2501 tests, 2497 pass, 0 fail, 4 skipped, and Pester 206 passed, 0 failed, 2 skipped; Windows 2501 tests, 2500 pass, 0 fail, 1 skipped, and Pester 208 passed, 0 failed.
- The three command lines are accepted by `braid check` and not listed by `braid init`: "a <name> inside a command is no placeholder, for braid check and braid init" passed in both `verify` jobs of that run.
- Every template placeholder is still refused by name: "every placeholder the packaged template writes is refused by name, alone and inside a command" passed in both `verify` jobs of that run.

## Assumed or not checked

- `first run (macos-latest)` did not run on aa5883a: it was cancelled because GitHub had no free macOS runner, and no step ran. It is not in `ci.checks`.
- inferred: the new accept test fails before the change: the old `PLACEHOLDER` pattern matched a `<…>` anywhere in a value, so `<name>`, `<flow>` and `<port>` were each reported.
