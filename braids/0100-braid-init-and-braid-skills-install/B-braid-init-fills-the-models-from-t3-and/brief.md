---
id: '0100/B'
title: "braid init fills the models from T3, and no placeholder passes"
status: Planned
labels: ["kind:story", "tier:M", "ask:architecture"]
dependencies: ['0100/A']
order: 20
---

## Goal

After `braid init` the models in BRAID.md are real ones from the user's own T3, not a guess or a blank; and `braid check` refuses a BRAID.md that still has a blank, so no agent ever runs a placeholder as the gate.

Expected size: about 400 lines in 8 files, tests included.

## Start here

- `src/commands/thread-check.ts` (a short read of T3 over the sign-in) and `src/t3mcp/client.ts`.
- `src/braids/limits.ts`: how a `models` line is read. `src/commands/launch.ts`: what a launch makes of it.
- `src/braids/check.ts`, `docsProblems` and `ciWarnings`; `src/braids/readiness.ts`.
- T3's public source at v0.1.17: `apps/server/src/mcp/OrchestratorMcpService.ts` (`capabilities`), `packages/contracts/src/orchestratorMcp.ts` (the result).

## Change

- `braid init`: signed in to T3, it calls `orchestrator_capabilities` and offers the providers that can run a task (`canRunChildTask`). One provider: no question. Several: one question, which one does the work (`--provider <name>` answers it). The coordinator, worker, researcher and steering roles get that provider; the reviewer a second one when there is one. The model is the user's favourite in T3, else the first listed, with T3's default options written out. It shows the lines before it writes them.
- Not signed in, T3 not running, or no secret store: init opens nothing by itself. It leaves the models to fill in and says the two ways: `braid t3 login` then `braid init` again, or `--model`.
- `braid check` and the board's "not ready" lines: a `<…>` left in BRAID.md's front matter is an error naming the key and what to do; `<pr>` and `<sha>` in `merge-gate` are real values. `braid check` also fails when `braids/` exists and BRAID.md is missing or lacks a required key, as `braid status` already says.
- From 0100/A: `--model` also fills `steering.fallback`, which should be another provider when there is one; an optional key's placeholder isn't listed as "Still to fill in"; a UTF-16 BRAID.md without a BOM is named as not UTF-8, not as missing its front matter, with a test that a BRAID.md that isn't UTF-8 stays byte-identical.
- `braid autonomy <preset>` shows a preset by name before any braid exists (from 2026-11-23-4p5c).
- Shared: `checkBraids` and `readiness`, used by CI, the board, `braid status` and `braid projects`.

## Already decided

- First step, before the rest is built: one read-only call of `orchestrator_capabilities` over braid's own sign-in, on the PM's go (rainy-wagon-6cqa, 2026-12-24): the worker runs it exactly once, from a one-off script outside the repository or the strand's own code, with no board or test run beside it.
  - Without `refresh` (T3 would probe every provider again and start processes) and without `search`.
  - It prints and stores only the number of providers and the field names: no token, account name, address or model list in the log, the report or the PR. braid's own code reads the sign-in; it is never printed or copied to a file.
  - If T3 refuses, or the answer has another form than expected: no second try with other rights. Report it, and build the fallback: `--model`, filled by the agent the user talks to, which can call that tool itself.
- braid holds no list of recommended models: names age, T3's list doesn't.
- T3's private files (its settings and database) are not read for this.

## Out of scope

- Choosing models by price or tier; changing models after the first setup; T3's version (0100/D).

## Plan

1. The one approved read of `orchestrator_capabilities` (done, see the log).
2. `src/t3/models.ts`: the read over the sign-in and the line per provider; `init` picks the provider and fills each role.
3. `src/braids/braid-md.ts`: required keys and placeholders, shared by `init`, `braid check` and readiness.
4. From 0100/A: fallback provider, optional placeholders, UTF-16; `braid autonomy <preset>`.
5. Tests with a stand-in T3; fixtures with `braids/` get a BRAID.md; docs.

## Completion

- [ ] `braid init` writes models T3 can run, for one provider, for several, and for none
  Proof: tests with a stand-in T3 giving a made-up answer with the same fields, never the real one; every line written is read back by the parser `braid launch` uses; a disabled provider is never offered.
- [ ] Signed out, it finishes, opens no browser and names both ways on
  Proof: tests for signed out, T3 not running and no secret store.
- [x] The real call works
  Proof: the log entry of the one call on T3 0.1.17: the number of providers and the fields used, no token and no account name.
- [ ] A placeholder or a missing BRAID.md fails `braid check`, and a complete one passes
  Proof: tests: the unfilled template (passes its gate and models today, 0188/A), each required key, `merge-gate` with `<pr>` accepted; this repository's own BRAID.md passes in CI.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
