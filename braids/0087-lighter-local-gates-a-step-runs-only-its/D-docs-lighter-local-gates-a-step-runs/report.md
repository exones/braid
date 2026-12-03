# 0087/D report

## What changed

- `BRAID.md`: `gate` is a section, `worker: npm run verify` and `braid: none`. The body says a worker runs the quick gate before any PR it opens and never the full suite (a shared-file fallback means the changed files' tests plus a few representative heavy users, named in the report; CI covers the rest), how long the quick gate usually takes, that `gate.braid` is `none` (CI runs the full suite on a braid branch's PR into `main`), that CI is waited on for every PR before review findings go back and before any merge, and that `npm run verify:full` runs locally only on request or before a release. `setup`/`test`/`shell` stay gone (#461).
- `braid gate` (`src/commands/gate.ts`): reads both forms through a new `gateValue(front, kind)`; the single line is both gates, the section names each. It runs the worker gate; `--braid` runs the braid gate; a gate of `none` prints that nothing runs and exits 0 without taking a slot. Help line in `src/cli.ts` updated.
- Skills: the worker skill's Start and gate step read the worker gate, and a new "Wait once for a long command" rule sits after "Don't poll". The coordinator skill points its own long commands at that rule ("Launch a subagent", step 4) and runs the braid gate before opening the final PR into `main` (Finish, step 1). `references/workflow.md` says which gate runs before which PR and that CI is waited on; the BRAID.md template has the section and its note; the brief template's gate box says "worker gate".
- Docs: development (quick gate as the worker gate, the shared-file fallback, `gate.braid` none, its usual duration, `verify:full` only on request), getting-started (`gate` forms), cli (`braid gate --braid`, `none`), decisions (D0087.2), roadmap (braid 0087), braids-format (the example gate box).

## Why

The user's plan extension (2026-12-03) and the PM: the local gate only has to catch what the change itself breaks, since CI runs the full suite on every PR. The waiting rule was settled by the user through the PM (2026-11-28): each turn makes T3 snapshot the checkout, so short watching turns cost more than the gate.

## Readers of `gate` (found with `rg -n '\bgate\b' src .agents/skills docs`)

| Reader | Change |
| --- | --- |
| `src/commands/gate.ts` (`braid gate`) | reads both forms; `--braid`; `none` runs nothing. Tests: `test/gate.test.ts` (`gateValue` on both forms, the section form run with `--braid` none and the worker command) |
| `src/braids/readiness.ts` (`REQUIRED_KEYS`) | unchanged: it checks that the top-level key `gate` exists, which both forms have. Test: `test/readiness.test.ts` "gate in BRAID.md counts in the single-line form and in the section form (0087)" |
| `src/board/demo.ts` | unchanged: demo text only |
| `.agents/skills/braid-worker/SKILL.md` | Start step 1 and the gate step read `gate.worker` or the single line |
| `.agents/skills/braid/SKILL.md` | reading list unchanged (`gate`); Finish step 1 runs `gate.braid` |
| `.agents/skills/braid/references/workflow.md` | which gate before which PR |
| `.agents/skills/braid/assets/braid-md.md`, `assets/brief.md` | the section and its note; "worker gate" box |
| `.agents/skills/braid-pm/SKILL.md`, `braid-reviewer/SKILL.md` | unchanged (they name the key `gate`, still right; the brief rules out other skills) |

## Waiting rule, quoted

- `.agents/skills/braid-worker/SKILL.md`, "Work", "Wait once for a long command": "wait in one call: in the foreground, or with one wait on the command's finish, with a time limit of about twice its usual time"; "Never watch its progress in repeated short turns: no progress monitors, no polling."; "When the limit passes, look once at what is running, stop it, and end your run reporting "gate hung at <step>" … to your coordinator; no retry loop."; "A hold or pause message may arrive only once the wait has ended; that is accepted."
- `.agents/skills/braid/SKILL.md`, "Launch a subagent" step 4: "A long command of your own (a gate, a test run, a build) you wait for once, as that skill's "Wait once" says, with a limit of about twice its usual time and no progress polling; when it passes, look once, stop the command and tell the user or the PM "gate hung at <step>", with no retry loop." "A hold or pause message may arrive only once the wait has ended; that is accepted."

## Docs checked

- Updated: docs/development.md, docs/getting-started.md, docs/cli.md, docs/decisions.md, docs/roadmap.md, docs/braids-format.md, the CLI's help text (`src/cli.ts`).
- Unchanged (still true): README.md (speaks of "the gate command" and `braid gate` generally), docs/board.md, docs/autonomy.md (merge-gate only), docs/npm-distribution.md. The picker and the pinned git settings sections of docs/development.md were already current from 0087/A to C.

## Validation

BRAID.md and the CLI are shared (the picker would run every test), so by the rule this strand adds: the docs gate, typecheck, build and targeted tests: gate, readiness, merge-gate, coordinate, facts. CI runs the full suite on this PR.

Open: none.

For later items: none.

Needs the user: process: this PR changes `BRAID.md` and the braid and braid-worker skills, which every braid agent reads; the user merges it with the braid's final PR into `main` (tier L).

## Impact

- `braid gate`: every project's `BRAID.md` with the single `gate:` line behaves as before (both gates are that command). New: the section form, `--braid`, `none`. No other code calls it.
- The two skills and `BRAID.md`: read by every braid agent here and in other projects; in a project with the single `gate:` line nothing changes except the waiting rule.

## Verified

- Docs gate, typecheck, build, targeted tests pass: `scripts/Test-DocsGate.ps1` exit 0 (`docs-gate: passed`), `npm run typecheck` 0, `npm run build` 0, `node --test test/gate.test.ts test/readiness.test.ts test/merge-gate.test.ts test/coordinate.test.ts test/facts.test.ts`: tests 62, pass 61, fail 0, skipped 1 (the SIGTERM test, skipped on Windows); 96 s in all. Re-run after the review fixes with the same five files: the same counts, and the docs gate passed again.
- `braid gate --braid` on this repository: `node dist/cli.js gate --braid` printed "braid gate: the braid gate in BRAID.md is none; nothing to run", exit 0; `gate --bogus` gave the usage error, exit 1.
- The five test files main added without the git pin (branch-only, check-changed, claude-settings, usage-t3, usage), which failed `test/git-pin.test.ts` in CI after the main merge, now import it; each already removes its scratch folder in `after`. `scripts/Test-Node.ps1` on git-pin and those five (with its leak check): tests 51, pass 51, fail 0, exit 0.
- Skill text stays self-contained: the docs gate's skill-text rule passed on the changed skills.

## Assumed or not checked

- inferred: the new gate tests fail on the old `gate.ts` (it read the section form's empty `gate:` line as no gate). A run against the old file was attempted, but rewriting the file for it broke the build, so it showed nothing.
- assumed: the full suite passes; CI runs it on this PR.
