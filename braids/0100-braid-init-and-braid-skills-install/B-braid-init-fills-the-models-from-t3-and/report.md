# 0100/B braid init fills the models from T3, and no placeholder passes

## What changed

- `braid init` fills the models from T3's own providers: one `orchestrator_capabilities` call over braid's sign-in (`src/t3/models.ts`), without `refresh` or `search`. It offers providers with `canRunChildTask`, asks one question when there are several (`--provider <name>` answers it), writes the favourite model, else the first listed, with T3's default options, and shows the lines before writing. The reviewer and `steering.fallback` get a second provider when there is one.
- Signed out, T3 not running, `access cli` or no secret store: the models stay placeholders; it names `braid t3 login` then `braid init`, and `--model`.
- With `--model`, `steering.fallback` takes another provider when T3 lists one.
- `braid check` and the "not ready" lines refuse a `<…>` in BRAID.md's front matter (`<pr>` and `<sha>` in `merge-gate` are real values); with `braids/`, a missing BRAID.md, front matter or required key is an error; a UTF-16 file is named as not UTF-8 (`src/braids/braid-md.ts`).
- Optional keys' placeholders are listed apart from "Still to fill in".
- `braid autonomy <preset>` shows a preset with no braid.
- The `models` line parser keeps a `/` inside a model id in the spaced form (`p / vendor/model / k=v`), still splits joined options (`p / m/k=v`), and ends a model at `;` or `(`, so a line without options reads right beside `; skill …`. A `--model` without a model is refused.
- On a partly filled BRAID.md, the reviewer's provider is none of those `coordinator` and `worker` already hold, and with only second roles left init asks nothing.
- The secret store read in `init` has a 10 s limit, then counts as no secret store.
- Test fixtures that had `braids/` and no complete BRAID.md got one. The comment in `first-run.yml` that said `braid check` passes without BRAID.md is updated.
- `test/node-check.test.ts` (from 0100/C) now imports the git pin first: `git-pin.test.ts` failed on the braid branch without it.

## Why

So the models after `braid init` are ones the user's T3 can run, and no agent runs a placeholder as the gate.

## Validation

CI at 63987ba2, all checks green (see Verified); locally only the type check.

## Open

- With several providers and `--yes` or no terminal, init leaves the models and asks for `--provider`: it never picks one itself.
- A second account of the same kind of agent counts as a second provider only when T3 has no other kind.
- The 10 s limit lets init go on; a native keyring call that never returns could still hold the process open at the end, as in `thread-check.ts`.

## Docs

- Updated: docs/cli.md, docs/getting-started.md, docs/autonomy.md, docs/board.md, docs/decisions.md, the CLI help (`src/cli.ts`).
- Unchanged, checked: README.md, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

Decisions: the reviewer's provider prefers another kind of agent over another account of the same; `--provider` is refused together with `--model`.

For later items:
- The board's read of `models.coordinator` (`src/board/inputs.ts`) needs options and a model id without `/`; a model with no options in T3 gives no expected model there. It could use `readModelLines`.

Needs the user: none

## Impact

- components: the `braid` CLI (`init`, `check`, `autonomy`, the `models` line parser) and the board's "not ready" lines. `parseModelLine` is read by `readModelLines` (launch, limits, pauses, pace); spaced, compact and mixed lines (`p / m/k=v`) read as before, except that a model now ends at `;` or `(` (before, `p / m; skill x` read `m;`).
- upgrade: a project with `braids/` and no complete BRAID.md, or with a `<…>` in its front matter, now fails `braid check` (also in its CI) and shows "not ready". `checkBraids` is unchanged, so `import-backlog` is not affected.
- install: none beyond the CLI itself.
- docs: see above.
- client communication: README unchanged; running coordinators need no news (no skill changed).

## Verified

- The one real call answered in the expected form (11 providers): log-2026-12-24-f3d6d441.md, `Measured:`.
- The worker gate passes: `npm run typecheck`, exit 0, no errors (local), and the same script runs in both `verify` jobs.
- CI is green on 63987ba2, the last code change, all 8 checks: [verify](https://github.com/exones/braid/actions/runs/51500214494), [first run and node floor](https://github.com/exones/braid/actions/runs/51500214373) (`first run` on Windows, Ubuntu and macOS).
- Node tests in `verify (windows-latest)`: 2496 tests, 2495 passed, 0 failed, 1 skipped; Pester 195 passed, 0 failed, 0 skipped.
- Node tests in `verify (ubuntu-latest)`: 2496 tests, 2492 passed, 0 failed, 4 skipped; Pester 193 passed, 0 failed, 2 skipped. The skipped Node tests on both systems are platform-only ones, none of this strand's.
- `init` writes models for one provider, several and none; a disabled provider is never offered; lines read back through `readModelLines`: the `init:` tests of `test/init-models.test.ts`, passed in both `verify` jobs.
- Signed out (also an expired sign-in), T3 not running and no secret store finish and name both ways on: `init: signed out, T3 not running, no secret store or a refusal…`, passed in both.
- A placeholder or a missing BRAID.md or required key fails `braid check`, a complete one passes, `merge-gate` with `<pr>` is accepted: the `braid check:` tests of `test/init-models.test.ts`; this repository's own BRAID.md: `a BRAID.md with the nested docs key reads as before (0056)`; all passed in both.

## Assumed or not checked

- assumed: the T3 of the real call is 0.1.17, as the PM measured on 2026-12-23; the call gave no version.
- not checked: a real `braid init` against a real T3 (the PM's live check).
- not checked: a favourite model from the real T3; none was in the real answer, the tests use a made-up one with the field as T3's source at v0.1.17 has it.
- not checked: a keyring call that never returns on a real host; the test covers the time limit with a stand-in store, not whether the process then exits.
