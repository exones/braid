# 0123 report

## What changed

- `scripts/Select-Tests.ps1`: `-Base <ref>` overrides the branch-name guess (a non-ref falls back to every test, naming it); nothing changed since the base now returns Mode `none` ("no tests: nothing changed since <base>") instead of every test.
- `scripts/Verify.ps1`: `-List` prints the suggestion and runs nothing else; `-Tests a,b` runs the docs gate, typecheck, build and only those files (missing file fails at once, before any step; a space-separated list is rejected with a message, since npm on Windows would otherwise keep only the first file); `-Base` is passed to the picker; `none` skips typecheck and build like docs-only (nothing changed, nothing to check).
- Worker skill gate line and `BRAID.md` `gate.worker`: the picker suggests; the worker lists, adds, drops, runs the explicit set, names both in its report; no full suite locally, CI runs it on every PR.
- Docs: `docs/development.md` updated, `docs/cli.md` unchanged, D0123.1 added with its history line, D0087.1 and D0087.2 reworded to "suggests" with their former text in the history's former wording.

## Decisions

- `braid gate --list` not added: `braid gate` takes a machine-wide slot and spawns BRAID.md's command with `shell: true`, so passing arguments through needs safe quoting on both platforms (more than a parameter). `-List` is cheap and `-Tests` is run directly with `npm run verify -- ...`, outside the slot. The cost: an explicit run does not go through `braid gate`'s two-slot limit.
- Nothing changed skips typecheck and build (like docs-only) rather than running them: nothing differs from the base.
- Base source in braid: `braid view <id>` already prints the item's base for a strand? Not checked in depth; a braid-computed base is not built here (out of scope).

## Impact

- `Select-Tests.ps1` callers: `Verify.ps1` only (plus the Pester suite). Its return object gains Mode `none`; `Verify.ps1` handles it. The shape for `all`, `picked`, `docs` is unchanged.
- A clean branch used to run every test; it now runs only the docs gate.
- Workers and coordinators reading `gate.worker` get the new rule; `braid gate` is unchanged (`test/gate.test.ts` passes).

## Verified

- List mode prints the suggestion and runs nothing: `pwsh -NoProfile -File scripts/Verify.ps1 -List` printed the changed files and "select-tests: every test: a shared or unclassified file changed" and exit 0; Pester case `Verify.ps1 -List` asserts no docs-gate, typecheck or test step.
- Explicit list: `npm run verify -- -Tests test/gate.test.ts,test/readiness.test.ts` printed `docs-gate: passed`, then typecheck and build, `test: 2 named file(s)`, `ℹ tests 24 / pass 23 / fail 0` (one skipped), exit 0. `-Tests test/nope.test.ts` fails with "no such test file: test/nope.test.ts" before the docs gate (Pester case).
- Nothing changed and `-Base`: Pester cases 'suggests no tests when nothing changed since the base', 'takes the base from -Base over the branch-name guess', 'runs everything when -Base is not a ref'. The old picker returned Mode `all` for nothing changed (the code line this replaces).
- Picker Pester suite: 27 passed, also with `BRAID_VERIFY_DEPTH=1` set as under `verify:full` (the spawned `Verify.ps1` cases clear it for the child and restore it; the guard is untouched). A space-separated `-Tests` list is rejected (Pester case; `PositionalBinding` is off so a stray argument can't land in `-Base`).
- Docs gate Pester suite (`Test-DocsGate.Tests.ps1`): 19 passed. Docs gate: passed. `braid check`: `braids OK: 115 braids, 226 strands`.

## Test selection (the new rule)

The picker suggested every test (`scripts/` and `BRAID.md` changed). Run: Pester picker suite, Pester docs-gate suite, docs gate (through `-Tests`), `test/gate.test.ts` and `test/readiness.test.ts` (parses `BRAID.md`). Added beyond the suggestion's import logic: the Pester suites (outside the node tests the picker lists). Dropped: the other ~90 node test files and the rest of the Pester suites: none imports or reads what changed (`Select-Tests.ps1`/`Verify.ps1` are only called by the gate and the picker suite); CI runs the full suite.

## Assumed or not checked

- assumed: `-Tests` through npm on Linux behaves as on Windows (comma list, `pwsh -File`); CI's Ubuntu run is the check.
- not checked: the full suite and `verify:full`; CI runs them.

For later items: a braid-computed base for the picker (`braid view` shows it) would let the worker skip `-Base`.
Needs the user: this PR changes skills and `BRAID.md`; the user merges it.
