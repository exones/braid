---
id: '0114'
title: "Docs-only CI recipe for projects using braid"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Projects using braid can make their planning PRs (changes only under `braids/`) take seconds instead of their full CI, from a short recipe in braid's docs, and the braid skill tells the user once when a project has no such path. The user, 2026-12-03: starting a braid in any project shouldn't wait for that project's full CI, because a plan is only docs.

Expected size: about 150 to 250 lines in 6 to 9 files.

## Cause

- #450 (plan-only PRs run a docs check only, braid 0112) did this for braid's own CI only: `.github/workflows/ci.yml` ("Decide fast path" step, D58) detects a PR whose changes are all under `braids/`/`epics/` and runs `scripts/Test-PlanDocs.ps1` (D0112.1) under the same required check names.
- `scripts/Test-PlanDocs.ps1` is braid-repo-specific: it runs braid's own compiled `dist/cli.js` and `scripts/check-markdown-links.mjs`, which needs braid's devDependencies (`remark-validate-links`, `.remarkrc.mjs`). The installed `braid` CLI has no link check, so another project can't reuse it.
- Projects using braid have their own CI, often tens of minutes, and every planning PR there runs all of it. Nothing in braid's docs or skill says how to avoid that, and the trap (`paths-ignore` on a required check blocks the merge forever) is easy to fall into.

## Start here

- #450's diff (`git diff 73e606f3 2f185e4c`) and `braids/0112-plan-only-prs-run-a-docs-check-only/` (brief, report): what to stay consistent with.
- `src/cli.ts` `case "check"` and `src/braids/check.ts` (`checkBraids`): where `braid check` lives.
- `docs/getting-started.md` (setting braid up in a project, the `ci` key paragraph, around line 43) and `.agents/skills/braid/references/setup.md`.
- `.agents/skills/braid/assets/braid-md.md`: the BRAID.md template and its key notes. BRAID.md keys are read one by one (for example `src/braids/evidence.ts`), so an unknown key is not an error.
- `.agents/skills/braid/SKILL.md`, "Plan" steps 3 to 6 (warnings shown with the plan; the plan-only sentence #450 added at step 6).
- `docs/npm-distribution.md`: the current CLI isn't on npm (the published `0.1.0` is older), so a CI job installs it another way.

## Change

- **The docs check, project-independent: `braid check --changed <base>`.** Decided, because it is the simplest thing another project can run: every project using braid already has the `braid` CLI and nothing else from braid, so a portable script would still need braid plus its own dependencies. It runs `braid check` as today (every brief) and then a dependency-free relative-link check on the Markdown files under `braids/` that changed in `git diff --name-only <base>...HEAD` (deleted files skipped): each relative link target (file or folder, after stripping `#anchor` and `?query`) must exist; links in code spans and fenced code, absolute URLs, `mailto:` and pure `#anchor` links are skipped. Anchors aren't checked (braid's own CI keeps the fuller remark check in `Test-PlanDocs.ps1`). Exit 2 on any error, naming file, line and target, like `braid check`. No new npm dependency. `--plan` and `--changed` don't combine.
- **The recipe:** new `docs/ci-plan-only.md`, linked from `docs/getting-started.md` (where `ci` is explained) and from `.agents/skills/braid/references/setup.md`. Short and copyable:
  - GitHub Actions: one pattern inside the project's existing required job(s): a first step that compares the PR diff against `github.event.pull_request.base.sha` and sets an output when every changed path is under `braids/`; when it is set, install `braid` and run `braid check --changed <base sha>`; every existing step gets `if: steps.<id>.outputs.plan-only != 'true'`. The job keeps its name, so the required checks report green. Say the trap plainly: `paths-ignore`/`paths` on a workflow whose checks are required leaves them "Expected" forever and blocks the merge; and with a matrix, every job needs the step. Use `fetch-depth: 0` (or fetch the base) so the diff works. Show how to install `braid` in CI the way that works today (check `docs/getting-started.md` and `docs/npm-distribution.md`; no npm publish), and say what that install costs in time if measured, else mark it not measured.
  - The docs check: `braid check --changed <base>`, what it checks and doesn't.
  - Other CI systems: one line on the principle (the required check still runs and reports success; only its body is cut short on a plan-only diff), no full recipes.
  - Mention that braid's own CI does this (D58, D0112.1) with a fuller link check.
- **BRAID.md:** an optional `ci-docs-only:` key in `.agents/skills/braid/assets/braid-md.md` (template line and one note line): the file or job that holds the project's plan-only path, or `none` when the project chose not to have one. braid's own `BRAID.md` gets `ci-docs-only: .github/workflows/ci.yml`. No code reads it; the skill does.
- **The braid skill (`.agents/skills/braid/SKILL.md`):** one line at planning: when `BRAID.md` has no `ci-docs-only:` key, say once, with the plan, "planning PRs here run the full CI; the recipe (`docs/ci-plan-only.md`) makes them take seconds (or set `ci-docs-only: none` to stop this note)". Nothing when the key is present, whatever its value. Keep #450's step 6 sentence; point it at `braid check --changed <base>` as the portable form.
- **`docs/cli.md`** and the CLI help line for `check`: the new option.
- **Tests:** `test/` node tests for `braid check --changed` on a fixture repository (temporary Git repo): a broken relative link in a changed brief fails naming it, a good one passes, an unchanged file with a broken link is not reported, a link inside a code span or fence is ignored, `--changed` without a base or with `--plan` is a usage error.
- **Decisions:** a `D0114.1` row in `docs/decisions.md` per its Numbering paragraph, with its line in `docs/decisions-history.md`.

## Change round 1 (the user's review, 2026-12-03)

- **BRAID.md `ci` becomes a section; no separate `ci-docs-only:` key.** The user's sketch:
  ```yaml
  ci:
    checks: [verify (ubuntu-latest), verify (windows-latest)]
    braids-only: .github/workflows/ci.yml   # where the plan-only path lives, or none
  ```
  The name is `braids-only` because the light path is for PRs that change only `braids/`, not docs in general. `checks` takes what `ci:` takes today (a list, `all`, `[]` or `none`). An optional `doc-only` sub-item (PRs that change only `docs/`) goes in only if it is cheap and consistent; otherwise it is documented as a possible later extension and report.md says so.
- **The old form keeps working.** `ci: [..]`, `ci: all`, `ci: []` and `ci: none` stay valid. Every reader accepts both forms: `ciChecks`/`ciAll` in `src/commands/coordinate.ts` and their callers (`done.ts`, `facts.ts`, `requests.ts`, `wait.ts`), `src/braids/readiness.ts` (`ci` a required key), the autonomy rule that a merging preset needs `ci` a list or `all`, and anything else that reads `ci` (search `src/` and `web/`). Node tests for both forms in each parser.
- Replace `ci-docs-only:` everywhere with `ci:` → `braids-only:`: `BRAID.md` (braid's own, in the new section form), the template `.agents/skills/braid/assets/braid-md.md`, `docs/ci-plan-only.md`, `docs/getting-started.md` (the `ci` paragraph), `docs/braids-format.md` if it describes BRAID.md, D0114.1 and its history line, the braid skill.
- **Rewrite the line in `.agents/skills/braid/references/setup.md`** so it says plainly what to notice and do, for example: "If the project's CI runs its full suite on PRs that change only `braids/` (a plan), planning waits for it every time. Point the user to the recipe, and record the outcome in `BRAID.md` as `ci:` → `braids-only:` (the workflow file) or `none`." Make the matching `.agents/skills/braid/SKILL.md` line consistent.
- Merge `origin/main` first (it has moved and also changes `.agents/skills/braid/SKILL.md`); keep both sides.

## Already decided

- Required check names stay and always report; never `paths-ignore` on a required check (D0112.1, #450).
- The skill and `BRAID.md` edits are asked for by the user in this item; the user merges the PR.
- One note per plan at most, silenced for good by any `ci-docs-only:` value.
- No change to braid's own `ci.yml` or `Test-PlanDocs.ps1` in this item.
- Other open PRs also change `.agents/skills/braid/SKILL.md` (fast lane F8, review starts alongside CI; #444, fresh coordinator sessions). If one merges first, merge `main` into this branch and keep both changes.

## Out of scope

- Publishing braid to npm, changing braid's own CI, full recipes for CI systems other than GitHub Actions, a board or `braid facts` feature that reads `ci-docs-only`.

## Completion

- [x] `ci` in BRAID.md takes the section form with `checks` and `braids-only`, and every reader accepts both the old and the new form
  Proof: the node tests for both forms per parser (command and pass counts) in report.md's Verified section, and `rg -n "ci-docs-only"` over the repository outside `braids/` returning nothing (output in the log).
- [x] The setup.md and SKILL.md lines say plainly what to notice and do, and record the outcome as `ci:` → `braids-only:`
  Proof: the diff of both lines.
- [x] `braid check --changed <base>` checks every brief plus the relative links of the Markdown changed under `braids/`, and fails naming a broken one
  Proof: the new node tests' run output (command and pass counts) in report.md's Verified section, covering the cases listed under Change.
- [x] The recipe `docs/ci-plan-only.md` exists with the GitHub Actions pattern, the `paths-ignore` trap, the CI install of braid and the other-systems line, and is linked from `docs/getting-started.md` and `references/setup.md`
  Proof: the diff; the docs gate's link check passes on it (CI run link in report.md).
- [x] The recipe's GitHub Actions detection step is correct
  Proof: its detection script run locally against this repository at two diffs (a `braids/`-only range such as `32c50136...a4f653fa` and one with a code change such as `73e606f3...2f185e4c`), output in the log showing plan-only true and false.
- [x] BRAID.md template documents the optional plan-only key (now `ci:` → `braids-only:`, round 1) and braid's own `BRAID.md` sets it
  Proof: the diff of `.agents/skills/braid/assets/braid-md.md` and `BRAID.md`.
- [x] The braid skill tells the user once, at planning, when the plan-only key (now `ci:` → `braids-only:`) is absent, linking the recipe
  Proof: the diff of `.agents/skills/braid/SKILL.md` (one line, plus the step 6 pointer).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The gate command from BRAID.md passes
  Proof: the full CI run on this PR's last commit (both `verify` checks, test counts) in report.md's Verified section; locally the worker runs only the targeted tests and `braid check`.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
