# Report: 0131 Reread braid skills after a compaction

## What changed

- `AGENTS.md`, section "Where to look" (after "Ordinary questions and small direct edits need no skill."): "After a context compaction, if you are working under a braid skill (braid, braid-pm, braid-worker, braid-reviewer, braid-researcher, and braid-experimenter once it exists), reread that skill's SKILL.md and every reference file it tells you to read before your next action. Don't act on remembered rules."
- `docs/getting-started.md`, new paragraph before "Start from the `braid` template": recommends the same line for a project's own `AGENTS.md` (or `CLAUDE.md`). Reason sentence: "A compaction summarizes the skills an agent read earlier into a paraphrase, and `AGENTS.md` is loaded again afterwards, so a rule there survives it." Pointer: "Braid 0124 (Changes know their impact) will later add a fuller checklist of what a project's `AGENTS.md` should hold."
- `D0131.1` in `docs/decisions.md` (last row of the table) and its dated line at the top of the decision log in `docs/decisions-history.md`. Decider: the user, 2026-12-04.

Docs: `docs/getting-started.md` updated; other `BRAID.md` docs unaffected. Skills, `CLAUDE.md` and `BRAID.md` untouched, as the brief says. `AGENTS.md` was changed with the user's explicit permission quoted in the brief; the user merges.

## Impact

none: a prose line in `AGENTS.md`, a docs paragraph and two decision entries. No code, test or format reads them beyond the docs gate.

## Verified

- Picker suggestion: `npm run verify -- -List` printed "select-tests: no tests, typecheck or build: only docs changed". Nothing added or dropped; the docs gate in the quick gate is the affected check.
- Gate: `npm run verify` exit 0, "docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1728" (first run failed only because `npm ci` hadn't been run in this checkout; rerun after `npm ci`).
- `braid check`: "braids OK: 121 braids, 226 strands".

## Assumed or not checked

- The full test suite was not run locally; CI runs it.
