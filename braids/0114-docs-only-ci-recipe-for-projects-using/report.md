## What changed

- `braid check --changed <base>`: `braid check` plus a dependency-free relative-link check of the Markdown under `braids/` that changed in `git diff <base>...HEAD` (deleted files skipped). New `src/braids/links.ts`, wired in `src/cli.ts` with help text. `--changed` without a base, with `--plan` or with an unknown base is an error.
- New recipe `docs/ci-plan-only.md`: GitHub Actions detection step inside the existing required job, the `paths-ignore` trap, building the CLI from a pinned commit (no npm publish), what the docs check does and doesn't, one line for other CI systems, braid's own CI as the fuller example. Linked from `docs/getting-started.md` and `references/setup.md`.
- BRAID.md `ci` may now be a section: `checks:` (what `ci:` took) and `braids-only:` (the workflow file holding the plan-only path, or `none`). The old forms (`ci: [..]`, `all`, `[]`, `none`) still work. `ciChecks` and `ciAll` in `src/commands/coordinate.ts` share a new `ciValue` that reads both; they were the only code reading `ci` (everything else calls them; `readiness.ts` only needs the `ci` key to exist). The template and braid's own `BRAID.md` use the section form. Nothing in code reads `braids-only`; the skill does. There is no `ci-docs-only:` key any more.
- A `doc-only` sub-item (PRs that change only `docs/`) is not added: it needs its own detection and a decision on what its light check is, so it is a possible later extension.
- braid skill step 6: `braid check --changed <base>` named as the portable form of #450's (plan-only PRs run a docs check only) sentence, plus the once-per-plan note when `ci:` → `braids-only:` is absent; `references/setup.md` says plainly what to notice (the project's full CI runs on a plan) and do (point to the recipe, record `braids-only:` or `none`). Merged `origin/main` (fresh coordinator sessions, #444, among others) and kept both sides.
- `docs/cli.md`, D0114.1 in `docs/decisions.md` and its line in `docs/decisions-history.md`; tests in `test/check-changed.test.ts`.

## Docs checked

- Updated: `docs/cli.md`, `docs/getting-started.md` (the `ci` bullet), `docs/ci-plan-only.md`, `docs/decisions.md`, `docs/decisions-history.md`, the CLI help text.
- Unchanged: `README.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md` (describes braid's own CI, which this item doesn't change), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Verified

- `braid check --changed` cases: `npm ci && npx tsc -p tsconfig.build.json && node --test test/check-changed.test.ts`: 6 tests, 6 pass, 0 fail (good link passes; broken link fails naming file, line and target; unchanged file with a broken link not reported; code span and fenced code ignored; deleted file skipped and broken brief still fails; missing base, `--plan` combination and unknown base are errors).
- Detection step: log entry "Measured" 2026-12-03: plan-only=true for `32c50136...a4f653fa`, false for `73e606f3...2f185e4c`, false for an empty base.
- Both `ci` forms: `npm run build && node --test test/readiness.test.ts test/check-changed.test.ts`: 21 tests, 21 pass, 0 fail; the new readiness test reads `ci: [..]`, `all`, `none`, `[]`, and the section with `checks:` a list, `all`, `none` or missing, with `braids-only` before or after it and a trailing comment, and `readiness` accepts each. braid's own `BRAID.md` (section form) is read by the existing nested-keys test in the same file. `rg -n ci-docs-only` outside `braids/` finds nothing (log, 2026-12-03).
- `node dist/cli.js check`: `braids OK: 105 braids, 222 strands`, exit 0.
- Link check (`scripts/check-markdown-links.mjs`) on the changed Markdown: no findings; it reports a planted broken link (log entry "Found" 2026-12-03).
- Full gate and both `verify` checks: CI on the last commit of this PR (not run locally by the fast lane).

## Assumed or not checked

- assumed: the recipe's docs-check step works in a hosted runner as written (clone of a pinned braid commit, `npm ci`, `tsc`, run `dist/cli.js`); the same build runs in braid's own CI, but the recipe's YAML was not run in GitHub Actions.
- not measured: the time the install adds (marked so in the recipe).
- not checked: `braid wait`, `accept`, `facts` and `requests` with a section-form `ci` end to end (they call the tested `ciChecks`/`ciAll`; no GitHub in the fast lane).
- not checked: the recipe on a matrix workflow or a non-GitHub CI system.

## Impact

- `ciChecks`/`ciAll` (`wait`, `done`, `facts`, `requests`, `accept --merge --preset`): same results for every old form (`rg` found no other reader of `ci`); they now also take the section form.
- `src/cli.ts` `check`: before, any argument was a usage error; now `--changed <base>` is accepted. Users of `braid check` without arguments or with `--plan` are unchanged (`rg "braid check"` found only docs and the board's own call of `checkBraids`, which is untouched).
- The braid skill's step 6 and `BRAID.md` template: projects without `ci:` → `braids-only:` see one extra note with each plan; no code reads the key.
- After the re-check (coordinator): `ciValue` no longer cuts a list at a ` #` inside a quoted check name (`ci: ["Test (node #1)", b]` read as none at eb5fc925); a comment is dropped only after the list's closing `]`. Three cases added to the readiness test.

For later items: a board or `braid facts` feature reading `braids-only` (out of scope here); a recipe for other CI systems.
Needs the user: none.
