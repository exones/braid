---
id: '0123'
title: "The test picker suggests, the worker decides"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The quick gate's test picker becomes a helper: it suggests tests with a reason for each, and the worker decides which tests to run. User, 2026-12-04: the final call is the worker's, because an agent sees consequences the import graph can't (tests that spawn the built CLI and never import the changed module, files read at runtime such as `BRAID.md`, behaviour that reaches other commands through shared data or formats). Also from the live check of 0087 (Lighter local gates): a branch with nothing changed picks every test, and the base is guessed from the branch name.

Expected size: tier S, about 60 to 150 changed lines in 6 to 9 files (two scripts, one Pester suite, the worker skill, `BRAID.md`, two or three docs). If the base option needs more than a parameter passed through, stop and tell the coordinator (the tier becomes M).

## Cause

- `scripts/Verify.ps1` (the quick gate, `npm run verify`, BRAID.md `gate.worker`) calls `scripts/Select-Tests.ps1` and runs exactly what it returns; there is no way to see the pick without running it, nor to run another set while keeping the gate's other steps.
- `scripts/Select-Tests.ps1`: `if (-not $changed.Count) { ... -Mode all ... 'every test: nothing changed ...' }`; `Find-Base` maps only `braid/<n>/<letter>-…` to its braid branch, and any other name (or a detached HEAD) compares with `origin/main`.
- `.agents/skills/braid-worker/SKILL.md` "Before opening the PR, run the worker gate …" and `BRAID.md`'s `gate.worker` bullet describe the pick as the set that runs, with a fixed fallback when everything is picked.

## Start here

- `scripts/Select-Tests.ps1`, `scripts/Verify.ps1`, `scripts/Test-Node.ps1`.
- `test/pester/Select-Tests.Tests.ps1` (the picker suite; run with `scripts/Test-Pester.ps1`, see its parameters).
- `src/commands/gate.ts` (`gateCommand`: accepts only `--braid` and `--no-wait`; spawns BRAID.md's command with `shell: true`), `test/gate.test.ts`.
- `docs/development.md` "Which tests the quick gate runs" and the quick-gate list above it; `docs/cli.md` (`braid gate`); `docs/decisions.md` D0087.1 and the Numbering paragraph; `docs/decisions-history.md` decision log.
- The worker skill's "Work" step on the gate, and `BRAID.md`'s `gate.worker` bullet.

## Change

1. **List mode.** `npm run verify -- -List` (or the spelling PowerShell parameters already use; say which) prints the suggested tests, each with its reason, sorted, and the mode (picked / every test with the shared files named / docs only / none), and runs nothing else: no docs gate, typecheck, build or tests. `braid gate --list`: add only if it is a simple pass-through of extra arguments to the gate command (append them to the command string, quoted safely on both platforms); otherwise leave `braid gate` as is and say why in the report.
2. **Explicit tests.** `npm run verify -- -Tests test/a.test.ts,test/b.test.ts` (or the form that works through npm on both platforms; check it, and document the exact form) runs the docs gate, typecheck and build as today, then only the named test files (no pick). Missing files fail with a clear message. `-All` stays.
3. **Nothing changed runs nothing.** When no file changed since the base, the picker suggests no tests and says so ("no tests: nothing changed since <base>"); the quick gate then runs the docs gate, typecheck and build and no tests (or skips like docs-only; pick one, say why).
4. **Base.** Add `-Base <ref>` to `Select-Tests.ps1` (and pass it through from `Verify.ps1`) so the worker can give the branch its brief names (`braid view <id>` shows the base); without it the branch-name guess stays the fallback. If a reliable source in braid itself is cheap (for example the item's base from the braid CLI's existing output), say so in the report but don't build it here.
5. **Worker skill** (`.agents/skills/braid-worker/SKILL.md`, the gate line in "Work") and **`BRAID.md`** (`gate.worker` bullet): the picker's list is a suggestion. The worker lists it first, starts from it, adds the tests its change reaches beyond imports (tests that spawn the built CLI, files read at runtime, shared data or formats), drops clear misses, runs that explicit set through the gate, and names in its report what it added or dropped and why. When the suggestion is every test because a shared file changed, the same judgment applies: no full suite locally. CI runs the full suite on every PR and is waited on before any merge. Skill text: describe behaviour; the skill may name the project's gate commands only as `BRAID.md` gives them (no `scripts/`, `docs/`, `src/`, `test/` or `../../` paths and no decision ids in skill files; the docs gate checks this). Keep it short: change lines, don't add sections.
6. **Docs.** `docs/development.md` (the quick-gate list and "Which tests the quick gate runs": list mode, explicit tests, base option, nothing changed), `docs/cli.md` if `braid gate` changes, and `D0123.1` in `docs/decisions.md` per the Numbering paragraph with its dated line in `docs/decisions-history.md`: the picker suggests and the worker decides the local test set; nothing changed suggests none; `-Base` overrides the branch-name guess. Reason: the user's request above. D0087.1 keeps its row but says "suggests" where it says the gate runs the pick only if it would otherwise be untrue (then put the former wording in the history per the Numbering paragraph).

## Already decided

- The user's request above (2026-12-04): the worker decides; no full suite locally; CI's full run on every PR.
- The picker's import-following rules and the shared-file list stay as they are.
- This PR changes skills and `BRAID.md` at the user's request; the user merges it. One PR into `main`.
- Use the new rule on this PR: run the picker's suggestion (it will say every test, since `scripts/` and `BRAID.md` change) plus your judgment: the Pester picker suite, `test/gate.test.ts` (and `test/readiness.test.ts`, which parses `BRAID.md`), and the docs gate (`scripts/Test-DocsGate.ps1` and its Pester suite). Never the full suite locally; CI runs it.
- #456 (worker pre-PR self-check) is postponed: don't touch it.
- Nothing personal in any commit (no user, machine or private project names, no local paths).

## Out of scope

- Changing how the picker follows imports or which files count as shared.
- Any change to CI or `verify:full`.
- Making braid compute the base itself (beyond saying in the report whether it is cheap).

## Completion

- [x] List mode prints the suggested tests with a reason each, sorted, and runs nothing
  Proof: a Pester case in `test/pester/Select-Tests.Tests.ps1` (or a Verify-level case if the suite already has the harness) checks the printed lines and that no typecheck, build or test ran; the command and its output in report.md.
- [x] An explicit test list runs the gate's other steps and only those tests
  Proof: a run of `npm run verify -- <explicit form>` on two files in report.md showing the docs gate, typecheck, build and exactly those two files' counts; a missing file fails with its message.
- [x] Nothing changed suggests no tests, and `-Base` overrides the branch-name guess
  Proof: Pester cases for both (fail before the change for the nothing-changed case), passing.
- [x] The worker skill and `BRAID.md` say the picker suggests, the worker decides and reports what it added or dropped, no full suite locally, CI on every PR
  Proof: the diff of those lines in report.md; the docs gate passes.
- [x] Docs updated (`docs/development.md`, `docs/cli.md` if `braid gate` changed) and `D0123.1` with its history line; `braid gate --list` has a node test if added
  Proof: report.md lists each doc as updated or unchanged; `test/gate.test.ts` passes if touched.
- [x] The Pester picker suite, the docs gate and its suite, and the node tests chosen for the change pass; `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md, with what was added to or dropped from the picker's suggestion and why.
