---
id: '0119'
title: "Skills are self-contained"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Every installed braid skill is self-contained: no skill file sends an agent to a file that exists only in braid's own repository. The user asked for this on 2026-12-03: "skill has to be self-contained, shouldn't contain files from outside what's installed".

Expected size: about 20 to 60 changed lines in 6 to 10 files, skills, one test and docs.

## Cause

`scripts/Install-Skills.ps1` copies only `.agents/skills/<name>/` into other projects (the six `braid*` skills, side by side). Skill text still points at braid-repository files. On 2026-12-03 coordinators in another project reloaded their skills, were sent to `docs/braids-format.md` and couldn't read it. Known cases:

- `.agents/skills/braid-pm/SKILL.md` ("The plan file"): plan front-matter fields are "in the project's `docs/braids-format.md`, Plan files" (also wrong: it is braid's doc, not the project's).
- `.agents/skills/braid/assets/brief.md`: "the braid repository's `docs/braids-format.md`".
- Likely more, found by a first sweep: `braid/references/limits.md` (`docs/cli.md`, `docs/board.md`), `braid/references/setup.md` and `braid/assets/braid-md.md` (`docs/getting-started.md`, `docs/ci-plan-only.md`). `README.md` / `docs/` in braid-worker, braid-reviewer and `braid-md.md` mean the target project's own docs and stay.

## Start here

- `scripts/Install-Skills.ps1`: what is installed and where (confirm `../braid/…` links between installed skills resolve).
- Every file under `.agents/skills/`: markdown links and plain or backticked paths to `docs/…`, `README.md`, `scripts/…`, `src/…`, `test/…`, or `../../` leaving the skill folders.
- `docs/braids-format.md` ("Plan files", brief and report sections) and `braid help` / `braid help <command>` output: what is already installed with the CLI.
- Existing skill and docs checks: `test/pester/` (`Check-MarkdownLinks.Tests.ps1`, `Install-Skills.Tests.ps1`), `scripts/check-markdown-links.mjs`, `scripts/Test-PlanDocs.ps1`, and any `test/*.test.ts` that reads skill files.
- `docs/decisions.md`: the Numbering paragraph and a recent row as an example; `docs/decisions-history.md`, the decision log.

## Change

1. **Sweep** every file under `.agents/skills/` for references that resolve outside the installed skills. A reference from one braid skill to another (`../braid/…`) is fine. List each hit and its fix in report.md.
2. **Fix each** with the smallest change that keeps one source of truth: a line or two saying what is needed, the CLI's help (`braid help …`) if it already carries it, or one reference file inside a skill (for example `braid/references/format.md` with only what agents need: brief, report, plan-file front matter). If text moves from `docs/braids-format.md` into a skill file, make the doc point at the skill file (or the reverse) so they can't drift, and name the source in report.md. Don't duplicate whole docs. Change lines; add no sections beyond that one reference file.
3. **Project files stay:** the target project's own `BRAID.md`, `AGENTS.md`/`CLAUDE.md`, `README.md`, `docs/`, `braids/`, `pm/`. Fix a sentence only where it is ambiguous ("the project's docs/…" meaning a braid doc).
4. **The check, in the docs gate:** the skills are installed publicly, so the rule runs in CI on every PR. Add it to `scripts/Test-DocsGate.ps1` (the docs gate `npm run verify` and CI's "Docs check" step run, so it also runs on the plan-only/docs-only fast path), not only as a standalone test. For files under `.agents/skills/`, a markdown link or a backticked relative path starting with `docs/`, `src/`, `scripts/`, `test/` or `../../` must stay inside the installed skill folders, with an allow-list for the project files in item 3. Keep it simple. Why the existing gate missed it: `scripts/check-markdown-links.mjs` only checks that a link resolves inside this repository (`../../../docs/braids-format.md` does), and backticked paths aren't checked at all. Add a Pester test (next to `test/pester/Test-DocsGate.Tests.ps1`) proving the gate fails on a planted bad link and passes on the fixed skills.
5. **Docs and decision:** `D0119.1` in `docs/decisions.md` per the Numbering paragraph (skills are self-contained, checked by the docs gate in CI on every PR; they are installed publicly into other projects without braid's repository), and its dated line in `docs/decisions-history.md`'s decision log. Update any doc from `BRAID.md` `docs` this makes untrue (for example `docs/development.md` if it describes the skill checks).

## Already decided

- The rule and reason are the user's (2026-12-03). The skill edits are asked for by the user; the user merges the PR.
- Fast lane: one worker, one reviewer, one PR into `main`.
- Nearby open PR: #456 (worker pre-PR self-check) edits skill text. Don't change it. If it merges first, merge `main` and resolve, keeping both.
- Nothing personal in any commit.

## Out of scope

- Rewriting braid's own docs beyond the pointers needed.
- Changing `scripts/Install-Skills.ps1` or what it installs.

## Completion

- [x] No installed skill file refers to a braid-repository file outside the installed skills
  Proof: report.md lists every hit of the sweep with its fix, and the sweep command with empty output after the change.
- [x] The docs gate runs the new check in CI on every PR; it passes, and fails on a planted bad link
  Proof: the gate's output passing, the Pester test's output (fail on a planted `docs/braids-format.md` link, pass on the fixed skills), and report.md naming the CI step that runs it.
- [x] `D0119.1` is in `docs/decisions.md` with its reason, and its line in the decision-history log
  Proof: the diff of both files.
- [x] The docs check passes, and docs from BRAID.md `docs` this makes untrue are updated or report.md says none are affected
  Proof: output of `braid check`, `node scripts/check-markdown-links.mjs` (or its npm script) and `pwsh -NoProfile -File scripts/Test-PlanDocs.ps1` passing.

## Plan

Extend the docs gate with a backticked-path check, fix the seven hits (plan-file fields move into braid-pm/references/plan-format.md, the rest point to `braid help` or public URLs), add a Pester case, D0119.1 and docs.
