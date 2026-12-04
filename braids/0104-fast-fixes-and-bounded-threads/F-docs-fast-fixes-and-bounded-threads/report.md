# 0104/F report: docs for the braid as a whole, and the conditional border reset

## What changed

- **Conditional strand-border reset.** New `limits:` key `border-reset-context` (`src/braids/limits.ts`, whole tokens, 1000 or more, default 140000), read with the other limits. The hand-off reference (intro and first table row, plus a "Your context size" paragraph), the braid skill's "After the merge" step 7 and the `BRAID.md` asset's `pm` line now say: at a strand or wave border, reset only when your context is over the key; below it, go on in the same session; the size valve is the backstop. An agent reads its size with `braid usage --since 2h --top 1000 --json`: among the entries whose `id` holds the last `:`-separated part of its T3 thread id, the newest `lastAt` is its current run and `contextNow` its context. It matches by id, not title: titles repeat (each run of a thread is its own entry), and the default `--top 10` can leave it out. If nothing matches, it resets when the context is large, with 140000 as the guide. `braid-pm` names no border, so it is unchanged.
- **braid's own `BRAID.md`:** `limits:` with `handoff-context: 190000` (the one `BRAID.md` edit the user asked for). The code default stays 300000 (log, `Decided:`): the 200k compaction is T3's behaviour for Claude threads, and other projects may run hosts or providers where 300k is fine.
- **Decisions:** D0104.6 (the conditional border reset and the 190000 setting); D0106.1 and D0116.1 reworded in place, their former wording under "Former wording" in `docs/decisions-history.md`, with log lines for D0104.6 and for D131, D0104.3 and D0104.5. D131 now says only the named `ci` checks count and the 2-minute start grace with `ci: all` or no names.
- **Docs and help:** `docs/cli.md` (the `limits:` block gains `border-reset-context`, braid's own 190000; the `braid pr wait` row: named checks only, start grace), `src/cli.ts` (the `pr wait` help line, same), `docs/board.md` ("Long threads": braid's 190000 and why; the valve as the backstop between borders), `docs/getting-started.md` (the `pm` line and the `limits` line), `README.md` (feature lines for the fast lane and item times), `docs/roadmap.md` (0104 built).

## Why

The user (via the PM, 2026-12-04) kept the strand-border reset but only above a threshold: a fresh session already starts near 70k tokens, so a smaller reset saves little; T3 now compacts idle Claude threads over 200k just before the prompt cache expires, so braid's own size valve must ask for the hand-off first (190k). The rest brings the docs up to date with 0104/A to E as a whole.

## Docs checked

- README.md: updated (fast lane, item times; the bounded-threads line from 0104/C stands).
- docs/getting-started.md: updated (`pm` line, `limits` line).
- docs/cli.md: updated (`limits` block, `pr wait` row). `braid times` and `braid launch --role fix` rows from D and B are correct.
- docs/board.md: updated ("Long threads").
- docs/autonomy.md: unchanged (no preset or stop case changes).
- The CLI help (`src/cli.ts`): updated (`pr wait` line); `times` and `launch` lines are correct.
- docs/development.md: unchanged (no setup or gate change).
- docs/decisions.md and docs/decisions-history.md: updated (above). The blocking wait (D131), the size valve (D0104.3) and the fast lane (D0104.5) already had entries.
- docs/braids-format.md: unchanged (no format change; its `braid limits` row doesn't list the valve keys).
- docs/roadmap.md: updated (0104 built).
- docs/npm-distribution.md: unchanged.

## Validation

Test set (the picker suggested every test, since `BRAID.md` and `src/cli.ts` are shared): `limits` (the new key), `board-limits`, `board-valve`, `board-steer` (`readLimits` users), `cli` (help text), `board-acting`, `evidence`, `launch`, `pauses`, `projects`, `readiness`, `import` (they read `BRAID.md` or the edited docs at runtime), `decisions`, `git-pin`, `claude-settings`. Dropped: the rest, which neither the limits parser nor the doc and help text reach.

## Proposed

`BRAID.md` (not edited; the size-valve keys are the defaults, written out only if the user wants them visible):

```yaml
limits:
  handoff-context: 190000   # already set by this strand
  thread-items: 3000
  handoff-idle: 45
models:
  fix: Claude_Everix / claude-opus-5-5 / effort=medium   # only if the fast lane's fix coordinator should differ from models.coordinator
```

`AGENTS.md`: none.

## Open

- Review bots: none known on this branch's CI; none read.

For later items: (1) from 0104/E, `braid launch --role fix` names the fast-lane reference by its path in this repository; in other projects it should name it by skill. (2) A read-only `braid usage --thread <T3 thread id>` printing that thread's current context would replace the reference's filter over `--json` (match by the id's last part, newest `lastAt`); not built here (new behaviour is out of scope).
Needs the user: none

## Impact

- `src/braids/limits.ts` `Limits` and `DEFAULT_LIMITS`: one more field, `borderResetContext`. Users (`src/board/limits.ts`, `src/board/steerer.ts`, `src/board/valve.ts`, `src/board/demo.ts`, `braid limits`) read only their own fields; an unknown-key error now lists the new key too. Pinned by `test/limits.test.ts` ("readLimits" deep-equal tests use `DEFAULT_LIMITS`).
- `BRAID.md`: the running board's size valve on this repository asks for a hand-off at 190000 tokens instead of 300000.
- The braid skills (installed into other projects): a coordinator no longer resets at every border; it reads its context first.

## Verified

- Gate: `npm run verify -- -Tests <15 files above>` exit 0 in 282 s: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1762`, `ℹ tests 184`, `ℹ pass 184`, `ℹ fail 0`, `ℹ skipped 0`.
- Review round 1 (the size read; only Markdown changed): `npm run verify -- -Tests test/import.test.ts,test/decisions.test.ts` exit 0, `docs-gate: passed … text=1763`, `ℹ tests 13`, `ℹ pass 13`, `ℹ fail 0`.
- The new test fails on a wrong default: with `borderResetContext` set to 150000 in the built `dist/braids/limits.js`, `node --test test/limits.test.ts` gave `pass 15`, `fail 1`; rebuilt, `pass 16`, `fail 0`.
- braid reads its own `BRAID.md`: `readLimits(".")` from the built `dist/braids/limits.js` on this checkout printed `{"session":90,"weekly":90,"buffer":5,"stale":10,"resumeGap":3,"threadItems":3000,"handoffContext":190000,"handoffIdle":45,"borderResetContext":140000}`.
- How the context size is read, by the reference's rule, for the 0104 coordinator's thread (`mcp:launch:67210ac7…`): `braid usage --since 2h --top 1000 --json` > file, then a filter keeping entries whose `id` contains `67210ac7cc186205bf9becfcb86d575dd6a264af580c7d8329c7bf999b76232b`, newest `lastAt` first, printed `threads 44, matching 4, newest: contextNow 128288, lastAt 2026-12-04T17:28:02.391Z, title 🧠 braid 0104 coordinator: Fast fixes and bounded threads`. The four matches are the thread's runs (`…%3Aordinal%3A25`, `45`, `50`, `57`, contexts 209855, 113728, 126475, 128288); the raw `id` holds the thread id encoded twice (`mcp%253Alaunch%253A67210ac7…`), which is why the rule matches its last part. Log `Found:` 2026-12-04.
- No unconditional border reset left: `grep -rn -i -E "strand border|wave border|another strand is left" .agents/skills docs` matches `braid-md.md:51`, `handoff.md:3,7`, `board.md:128`, `cli.md:98`, `getting-started.md:47,52` (each conditional on `border-reset-context`), `decisions.md:156,157,161` (D0106.1, D0116.1 and D0104.6, conditional) and `decisions-history.md` (former wording and the dated log). The braid skill's step 7 (`SKILL.md:143`) reads the size first.
- The hand-off table's rows: the conditional border, daily (coordinator), `pm.context-reset` (PM), the size valve, a long wait (`.agents/skills/braid/references/handoff.md`).

## Assumed or not checked

- inferred: the newest `lastAt` among a thread's entries is its current run (it was for the 0104 coordinator: ordinal 57, the latest); a thread id with no `:` (a UUID) is matched whole, not checked live. Where T3's database isn't readable the skill text falls back to "reset when the context is large".
- not checked: the conditional border reset live in a running braid.
- assumed: T3 compacts idle Claude threads at 200k just before the cache expires (the user's report via the PM); not measured here.
