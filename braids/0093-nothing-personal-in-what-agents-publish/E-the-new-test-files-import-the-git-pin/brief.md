---
id: '0093/E'
title: "The new test files import the git pin first"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 50
---

## Goal

CI is green on the final PR #736 again. `main` now requires that every test file imports `./support/git-pin.ts` first ("every test file imports the pin first" in `test/git-pin.test.ts`), so that no test reads the real home folder or git settings. Two test files of this braid don't: `test/board-answer-refused.test.ts` and `test/private-text.test.ts`. The failing run: https://github.com/exones/braid/actions/runs/51453628712/job/159001082369

Expected size: about 2 lines in 2 files.

## Start here

- `test/git-pin.test.ts`, the last test; `test/reserve.test.ts`, line 1, for the form.
- `test/support/git-pin.ts`: what the pin changes (a scratch home folder, git settings).

## Change

- `test/board-answer-refused.test.ts`, `test/private-text.test.ts`: the pin as the first import.
- Only if the scratch home changes what one of them tests (a path into the home folder, `~`): the smallest fix that keeps what is asserted.

## Out of scope

- Product code, skills, docs, other tests.

## Completion

- [x] Both files import the pin first and still assert what they did
  Proof: the diff; CI's full suite passes on Windows and Ubuntu, "every test file imports the pin first" and both files' tests included.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md says none are affected, with why.
- [x] The worker gate from BRAID.md passes, and CI is green on Windows and Ubuntu on the final code
  Proof: the gate's exit code and the CI run in report.md's Verified section; commits after that one change only `braids/`.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Add `import "./support/git-pin.ts";` as the first import of both test files. Both already load the pin through `./support/done-fixtures.ts`, whose first line is that import, so the scratch home and git settings already apply to them: only the order rule is unmet, and nothing else should need a change. Install packages for the type check, run `npm run typecheck`, push, open the PR into the braid branch; CI proves the suite.
