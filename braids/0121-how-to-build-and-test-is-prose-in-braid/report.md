# Report: Project know-how lives in AGENTS.md

## What changed

- `BRAID.md`: removed `setup:`, `test:` and `shell:` from the front matter; no new section. `shell:` was only project knowledge (`AGENTS.md` already names pwsh 7.6+), so it went too.
- `AGENTS.md`: one added line: npm scripts are in `package.json`; a Node test file runs after a build (`npm run build`, then `node --test test/<file>`); Pester suites run through `scripts/Test-Pester.ps1`; setup details are in `docs/development.md`.
- Worker skill: reads `AGENTS.md`/`CLAUDE.md` for how to build and test and uses it where the task calls for it; the key names left step 1 and the focused-tests line; an old `setup:`, `shell:` or `test:` line in `BRAID.md` is read as the same kind of guidance.
- Template `braid-md.md`: drops `shell`, `setup`, `test`; one line says project how-to (including per-worktree caches) belongs in `AGENTS.md`.
- Docs: `docs/getting-started.md` (key list, large-repo example's `setup:` line became an "How to build" `AGENTS.md` example, "Caches and disk"); D104 note; `D0121.1` in `docs/decisions.md` and its dated line in the history's decision log.
- Why: user redirect 2026-12-03: `BRAID.md` holds only what braid needs; agents read `AGENTS.md` anyway.

Docs checked: `getting-started.md` updated, `decisions.md` updated, `decisions-history.md` updated; `development.md`, `README.md`, `cli.md`, `board.md`, `braids-format.md`, `autonomy.md`, `npm-distribution.md` unchanged (the sweep hits there are `braid notify setup` or unrelated words).

## Impact

- The three keys are read by no code (`rg` over `src/` finds only spawn `shell` options and comments); only agents read them. Other projects' `BRAID.md` files keep working: the worker skill reads an old line as guidance. none beyond that.

## Verified

- `braid check`, `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` and its Pester suite (`Tests Passed: 19, Failed: 0`): exit 0 each, output in the run's artifacts folder.
- `rg -n "setup|test:|\`test\`|\`shell\`" .agents/skills` before and after: before 14 hits, the worker lines 12, 14, 48 and the template lines 14 to 16 and 47 named the keys; after, the remaining hits are the worker line 14 (the old-project note, intended), the reviewer's "setup or performance claim" and other uses of the word "setup" in evidence/inbox text, unrelated to the keys.
- `rg -n -i "need|must|always|first|required"` over the added lines of `AGENTS.md` and `.agents/`: empty.
- Skill files contain no `docs/`, `src/`, `scripts/`, `test/` or `../../` paths and no decision ids (docs gate passes).

## Assumed or not checked

- The full test suite was not run locally; CI runs it.
