---
id: '0121'
title: "Project know-how lives in AGENTS.md"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Project know-how (how to build and test) lives in `AGENTS.md`, not in `BRAID.md`. User redirect, 2026-12-03: `BRAID.md` holds only what the braid system needs (gate, main, ci, run, models, docs, autonomy and so on); agents already read `AGENTS.md` and know how to work with a project. This replaces the first plan, a `## Working with this project` section in `BRAID.md`. Earlier words of the user: "I don't want it to be mandatory. I just want workers to know how to do things, not be forced to do them."

Expected size: about 20 to 40 changed lines in 6 to 8 files: BRAID.md, AGENTS.md, two skill files, docs.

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

1. `BRAID.md`: remove `setup:` and `test:` from the front matter, and add no section for them. Remove `shell:` too if it is only project knowledge (the worker's call; say which in report.md). Check with `rg` that nothing in `src/` reads these keys.
2. `AGENTS.md` (the user asks for this change): add only what is missing, in a line or two, without explaining npm: the standard npm scripts are in `package.json`; Node tests run per file after a build (`npm run build`, then `node --test test/<file>`); Pester suites run through `scripts/Test-Pester.ps1`; setup details are in `docs/development.md`. It already names the Node and pwsh versions.
3. Skills: the worker skill reads `AGENTS.md`/`CLAUDE.md` for how to build and test and uses it as its task needs; drop the `setup` and `test` key mentions (step 1's key list, step 3 and the focused-tests line). In an old project, a `setup:` or `test:` line in `BRAID.md` is read as the same kind of guidance. The template `braid/assets/braid-md.md` drops `setup` and `test`; its cache line and a short note say project how-to belongs in `AGENTS.md`. Sweep every skill for other lines naming these keys.
4. Docs: `docs/getting-started.md` (key list, the large-repo example's `setup:` line moves to an `AGENTS.md` line, "Caches and disk"); D104's "per-worktree caches in `setup`"; anything else the sweep finds.
5. `D0121.1` in `docs/decisions.md` per the Numbering paragraph, with its dated line in `docs/decisions-history.md`: `BRAID.md` is for braid's own settings, and how to build and test a project lives in `AGENTS.md`. Reason: agents read `AGENTS.md` anyway, it keeps one source, and nothing forces a setup run.

## Already decided

- The user's redirect above (2026-12-03): project knowledge belongs in `AGENTS.md`; `BRAID.md` holds only what the braid system needs. The section idea is dropped.
- Small and descriptive; nothing mandatory: no "needs", "must", "always", "first" or "required" in the new `AGENTS.md` lines, the skill lines, the template text, the docs and the decision line.
- No new format, key or code: nothing in `src/` reads these keys.
- Skill text passes the docs gate's rule from #459 (no `docs/`, `src/`, `scripts/`, `test/`, `../../` paths and no decision ids in skill files).
- This PR changes skills, `AGENTS.md` and `BRAID.md` at the user's request; the user merges it.
- Nearby: braid 0087 edits the worker skill's gate lines; braid 0120 edits the hand-off reference. Change only the setup and test lines; if either lands first, merge `main` and keep both. #456 is postponed: don't touch it.
- Nothing personal in any commit.

## Out of scope

- Changing `gate:`, `shell:` or `run:`, or how the gate runs.
- Any CLI change.

## Completion

- [x] No skill or template tells agents to run setup or names `setup`/`test` as BRAID.md keys; the worker skill reads `AGENTS.md` for how to build and test and uses it as the task needs, and an old `setup:` or `test:` line is still read as that kind of guidance
  Proof: `rg -n "setup|test:" .agents/skills` before and after in report.md, with each remaining hit explained; the diff of the worker skill lines.
- [x] `BRAID.md` has no `setup:` or `test:` key and no new section; `AGENTS.md` has the few added lines; the template drops both keys and says project how-to belongs in `AGENTS.md`
  Proof: the diff of the three files; `rg -n -i "need|must|always|first|required"` over the new `AGENTS.md` lines, the skill lines and the template text empty, or each hit explained in report.md.
- [x] `D0121.1` is in `docs/decisions.md` with its reason, and docs from BRAID.md `docs` this makes untrue are updated or report.md says none are affected
  Proof: the diff, and report.md listing each doc checked as updated or unchanged.
- [x] The docs checks pass
  Proof: output of `braid check`, `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` and its Pester suite passing; CI runs the full suite.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
