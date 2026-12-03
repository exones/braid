---
id: '0087/D'
title: "Docs: Lighter local gates: a step runs only its tests"
status: To Do
labels: ["kind:task", "tier:L"]
dependencies: ['0087/A', '0087/B', '0087/C']
order: 40
---

## Goal

The docs and BRAID.md describe the quick and full gates as they now are, BRAID.md says which gate a worker runs when, and the braid-worker and braid skills say how to wait for a long command.

Expected size: about 80 lines in 6 to 8 files.

## Start here

- Everything this braid changed, from its first strand: `git diff main...braid/0087-lighter-local-gates-a-step-runs-only-its` and the strands' report.md files.
- `BRAID.md`: `gate`, `test` and the body.
- The docs listed under `docs` in BRAID.md, especially docs/development.md (setup and the gate) and docs/decisions.md.

## Change

- `BRAID.md`: the single `gate:` becomes two keys (the user, 2026-12-03, plan extension): `gate: worker`, the targeted tests a worker runs before any PR it opens (a strand PR into its braid branch, or a story's PR into main): `npm run verify` (affected tests) plus targeted runs, relying on CI's full suite. A worker never runs the full suite: when the picker falls back to every test because a shared file changed, the worker runs the tests for the files it changed plus a few representative heavy users of that shared file (named in its report), and CI's full run on the PR covers the rest (the PM, 2026-12-03); `gate: braid`, what runs before a braid branch's PR into main: the full gate or none; here none, relying on CI (no local `npm run verify:full`). The body says CI checks (`ci.checks`) are waited on for every PR before review results are acted on and before any merge, and how to run every test locally on request (`npm run verify:full`, also before a release). The user asked for this change (the goal), and the user merges it in the braid's final PR into main.
- Everything that reads `gate` from BRAID.md (the braid CLI, the skills, the brief template, docs/braids-format.md or wherever BRAID.md's keys are described): find each reader with `rg`, make it read the two keys (a project with the old single `gate:` keeps working as both), and list each in report.md. A reader in product code is a src change with its tests.
- The docs from BRAID.md `docs`, as a whole: docs/development.md (the quick gate, the picker, what counts as shared, the pinned git settings), the decisions record (why the local gate runs only affected tests while CI runs all, citing D104), roadmap status, and any README or help text these changes make untrue.
- `.agents/skills/braid-worker/` and `.agents/skills/braid/` (the coordinator), one rule on waiting for long commands (the gate, a test run, a build); each turn makes T3 take a git snapshot, so tiny turns cost:
  - Wait once: in the foreground, or with one wait on the command's finish, with a time limit of about twice the command's usual time (for the quick gate, from 0087/A's measured time).
  - Never watch progress in repeated short turns: no progress monitors, no polling.
  - When the limit passes: look once at what is running, stop it, and report "gate hung at …" to the coordinator (the coordinator: to the user or the PM). No retry loop.
  - A hold message may arrive only once the wait ends; that is accepted.
  Put it where each skill already talks about running the gate or waiting, in the skills' own style, without repeating it elsewhere.
- Shared: BRAID.md and the two skills, read by every braid agent in this and other projects.
- In report.md, list each doc checked as updated or unchanged.

## Already decided

- This strand edits BRAID.md and two skills, which agents read: tier L, and it is handed over to the PM and the user for the merge, not merged under the preset (AGENTS.md).
- The user decided the waiting rule (2026-11-28, through the PM: "I agree with your propositions"); its four points above are settled, only the wording and placement are the worker's.
- No change to other skills, AGENTS.md or CLAUDE.md.
- #461 (Project know-how lives in AGENTS.md, the PM's fast lane F15; merged into main 2026-12-03 at 474f9728): BRAID.md no longer has `setup:`, `test:` or `shell:`; how to build and test lives in AGENTS.md, and the skills no longer tell agents to read AGENTS.md/CLAUDE.md or run setup first. Merge origin/main into this strand's branch first, then make the `gate: worker`/`gate: braid` edits to BRAID.md and the worker skill next to those changes, keeping both; don't bring back the removed keys. Where this brief names BRAID.md's `test`, read it as gone.
- Skills are self-contained (#459, merged 2026-12-03): the waiting rule and any other skill text this strand adds name no braid-repository paths and no decision ids; the docs gate's skill-text rule checks it in CI on every PR touching skills, and the quick gate runs it locally. Those references go in docs/ and the decisions record instead.

## Out of scope

- Any change to the gate's behaviour.

## Plan

1. Merge origin/main (both sides kept in docs/decisions.md).
2. `gate` as a section (`worker:`, `braid:`), like `ci:`; the single line stays both. `braid gate` reads `worker`, `--braid` the braid gate, `none` runs nothing; tests on both forms in gate and readiness tests.
3. BRAID.md, its template, the worker and coordinator skills, workflow.md and the brief template's gate box.
4. Docs: development, getting-started, cli, decisions (D0087.2), roadmap, braids-format.
5. Quick gate: BRAID.md and the CLI are shared, so targeted tests (gate, readiness, merge-gate, coordinate, facts, help) plus the docs gate, typecheck and build; CI the rest.

## Completion

- [x] BRAID.md has `gate: worker` and `gate: braid` in place of `gate:`, and the CI waiting rule
  Proof: BRAID.md in the PR: `gate: worker` the quick gate before any worker PR, saying a worker never runs the full suite (a shared-file fallback means targeted plus representative tests, CI for the rest), `gate: braid` none here (CI), CI checks waited on for every PR before review results are acted on and before any merge.
- [x] Every reader of BRAID.md's `gate` handles the two keys, and a BRAID.md with the old single `gate:` still works
  Proof: report.md lists each reader found with `rg` and how it changed; for product code, a test on each form.
- [x] The braid-worker and braid skills each carry the waiting rule: wait once with a limit of about twice the usual time, no progress polling, on timeout look once, stop and report "gate hung at …", a hold may arrive only after the wait
  Proof: the two skill diffs in the PR, each point quoted in report.md with its file and section.
- [x] The docs from BRAID.md `docs` describe the quick and full gates, the picker and the pinned git settings as they now are; report.md lists each doc checked as updated or unchanged
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the quick gate's output in report.md's Verified section; CI runs the full suite.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
