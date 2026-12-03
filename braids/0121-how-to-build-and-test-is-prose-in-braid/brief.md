---
id: '0121'
title: "How to build and test is prose in BRAID.md"
status: To Do
labels: ["kind:story", "tier:S", "fast"]
dependencies: []
delivery: epic
---

## Goal

`BRAID.md` explains what is project-specific about working with it (runtime version, how the test suites run) as a few lines of reference prose in a section `## Working with this project`, not a `setup:` command that every worker runs first. The user, 2026-12-03: the prose should "just explain what should be done how, but not say: always run this"; "it's not really setup, it's really how to work with the project"; "I don't want it to be mandatory. I just want workers to know how to do things, not be forced to do them."

Expected size: about 20 to 40 changed lines in 6 to 8 files: BRAID.md, two skill files, docs.

## Cause

- `BRAID.md` front matter: `setup: npm ci, with Node.js 26 on PATH (docs/development.md)`.
- `.agents/skills/braid-worker/SKILL.md`, step 1 names `setup` among the keys, and step 3: "Use `setup` (first, in a new checkout), `shell` and `test` when provided". Every worker runs it first, as a command, whatever its task.
- `.agents/skills/braid/assets/braid-md.md`: `setup: "<optional: run first in a new worktree, ...>"`, and the line "Caches other builds clean (NuGet, Gradle): a per-worktree folder in `setup`."
- A survey (2026-12-03): installs here take about 10 to 30 s, and most agents installed only when a build or test needed it. This is about clear guidance, not speed.

## Start here

- `BRAID.md`: front matter and body.
- `.agents/skills/braid-worker/SKILL.md`: steps 1 and 3 of its first list.
- `.agents/skills/braid/assets/braid-md.md`: the `setup:` line and the per-worktree cache line.
- `docs/getting-started.md`: the key list ("optional `shell`, `setup` and `test`"), the large-repo example (`setup: "git submodule ..."`) and "Caches and disk".
- `docs/decisions.md`: D104 names "per-worktree caches in `setup`"; the Numbering paragraph for the new line's form.
- `docs/development.md`: what a clean checkout needs, the build and one test, for the prose and the link.
- `rg -n "\bsetup\b" .agents/skills docs src`: confirm nothing else (no code reads `setup`; `braid notify setup` is unrelated).

## Change

1. `BRAID.md`: drop the `setup:` key. Add `## Working with this project` to the body: a few lines at most, only what an agent can't guess from the ecosystem and `package.json`. Here: Node.js 26 on PATH; how the test suites differ (one Node test file: `npm run build`, then `node --test test/<file>`, since the tests run from `dist/`; the Pester suites through `scripts/Test-Pester.ps1`); pointers to the `package.json` scripts and [development](docs/development.md). No general npm knowledge (no `npm ci`/`npm install`/lock-file explanations). Leave `test:` in the front matter unless it plainly reads better in the section; say which in report.md.
2. `.agents/skills/braid-worker/SKILL.md`: step 1 names the section instead of `setup`; step 3 says `BRAID.md` explains how to build and test the project (its `## Working with this project` section, or a `setup:` line in older projects) and the worker uses it as its task needs. No "first", "always" or "run".
3. Any other skill line that tells agents to run `setup` (sweep all of `.agents/skills/`; none expected beyond the two files here).
4. `.agents/skills/braid/assets/braid-md.md`: drop `setup:` from the front matter; add the section to the body with one short prompt: list only what is project-specific (runtime versions, how test suites differ, per-worktree cache folders, pointers to the build scripts and dev docs), not tool basics; the cache line points to the section.
5. Docs: `docs/getting-started.md` (key list, the large-repo example moves its `setup:` content to a section snippet or a line saying it goes in the section, "Caches and disk"); D104's "in `setup`" gets a short note or the new line covers it; any other doc the sweep finds. Old `setup:` lines are still read as the same guidance.
6. `D0121.1` in `docs/decisions.md` per the Numbering paragraph, with the reason, and its dated line in `docs/decisions-history.md`'s decision log if that is where the Numbering paragraph says it goes.

## Already decided

- The user's words above; the section name `## Working with this project` is the user's pick (2026-12-03).
- Only what is project-specific; no tool basics. Reference knowledge, not a procedure: each item says what a tool or step is for and when it becomes relevant ("`npm run build` writes dist/, which the tests and the CLI run from"); never what a checkout "needs", and no "needs", "must", "always", "first", "required" or step lists, in BRAID.md's section, the template prompts, the skill line, the docs and the decision line.
- No new format, key or dependency graph, and no code: nothing in `src/` reads `setup`.
- Skill text passes the docs gate's rule from #459 (no `docs/`, `src/`, `scripts/`, `test/`, `../../` paths and no decision ids in skill files). BRAID.md is the project's own file, so its links to `docs/` are fine.
- This PR changes skills and BRAID.md at the user's request; the user merges it.
- Nearby: braid 0087 (Lighter local gates) splits `gate:` and edits the worker skill's gate lines; braid 0120 (Hand-offs a fresh session can find) edits the hand-off reference. Change only the setup lines so merges stay easy; if either lands first, merge `main` and keep both. #456 (worker pre-PR self-check) is postponed: don't touch it.
- Nothing personal in any commit.

## Out of scope

- Changing `gate:`, `shell:` or `run:`, or how the gate runs.
- Any CLI change.

## Completion

- [ ] No skill or template tells agents to run setup first; the worker skill says BRAID.md explains how to build and test and to use it as the task needs, and an old `setup:` line is still understood as that guidance
  Proof: `rg -n "setup" .agents/skills` before and after in report.md, with each remaining hit explained; the diff of the worker skill lines.
- [ ] `BRAID.md` has `## Working with this project` in descriptive prose and no `setup:` key; the template has the section with short prompts and no `setup:` line
  Proof: the diff of both files; `rg -n -i "need|must|always|first|required"` over the new section, the template prompts and the worker skill line empty, or each hit explained in report.md.
- [ ] `D0121.1` is in `docs/decisions.md` with its reason, and docs from BRAID.md `docs` this makes untrue are updated or report.md says none are affected
  Proof: the diff, and report.md listing each doc checked as updated or unchanged.
- [ ] The docs checks pass
  Proof: output of `braid check`, `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` and its Pester suite passing; CI runs the full suite.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
