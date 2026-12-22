# 0124/C: Docs: Changes know their impact

The docs now describe what braid 0124 changed, from its first strand. That covers impact per strand by area, the reader and writer search, data-change care, the plan's Impact estimate, impact boxes as routine, the reviewer's total and the `braid check` rule. A new page, [docs/agents-md.md](../../../docs/agents-md.md), lists what a project's `AGENTS.md` holds for braid. braid's own `AGENTS.md` follows it and now has an `## Impact areas` section.

## The checklist and what reads each line

| Checklist line | Read by |
| --- | --- |
| Names and what to leave alone | braid-worker "Start" step 3 (follow project conventions) and "Work" (keep edits in the worktree, protect real application data) |
| Toolchain, build and test | braid-worker "Work" (focused tests, worker gate); `.agents/skills/braid/assets/braid-md.md` (build and test belong in `AGENTS.md`); getting-started "braid on a large repo" (How to build, Caches and disk) |
| Commit and merge rules | braid-worker "Deliver" step 1; braid-pm start step 5 and "The exception line" (`AGENTS.md` keeping `main` the user's); the workflow reference |
| Hard limits | stop-cases (`security`, `outward`, `process` rows); braid skill ground rules |
| Path stops | `braid-md.md` template ("Path stops go in `AGENTS.md`"); getting-started "Path stops" |
| Where to look | the agent choosing a skill; the skills' descriptions say who launches worker, reviewer and researcher |
| Reread after a compaction | getting-started "BRAID.md" section (the exact line) |
| `## Impact areas` | braid-worker "Deliver" step 0; braid skill "Plan" step 5 (Impact estimate) and "After the merge" step 4; braid-reviewer (the total) |

## braid's AGENTS.md against the checklist

| Checklist line | AGENTS.md |
| --- | --- |
| Names and what to leave alone | present before ("Project facts": names, `.braid/`, leave `.agento/` and `.crew/` alone) |
| Toolchain, build and test | present before ("Project facts": Node.js, ESM, PowerShell, `npm run build` then `node --test`, Pester) |
| Commit and merge rules | present before (Conventional Commits, merge commits; merges into `main` are the user's) |
| Hard limits | present before ("Hard limits") |
| Path stops | present before, as a hard limit: changes to `.agents/skills/`, `AGENTS.md`, `CLAUDE.md`, `BRAID.md` only on the user's request; no other path is special here |
| Where to look | present before ("Where to look") |
| Reread after a compaction | present before ("Where to look", the compaction line) |
| `## Impact areas` | added: components, data, install, upgrade, docs, client communication, as the brief lists them |

## Docs from BRAID.md `docs`

Public:
- `README.md`: updated. A "Changes know their impact" bullet under What braid does, and the new page in the docs table.
- `docs/getting-started.md`: updated.
  - The "will later add" line now points at the new page.
  - A paragraph on impact per strand, boxes and the final review.
  - The `evidence-from` bullet says a later value also raises the `## Impact` cutoff, and an earlier one doesn't lower it below 0124.
- `docs/cli.md`: unchanged. 0124/A already describes the `## Impact` check in the `braid check` row.
- `docs/board.md`: unchanged. The board shows nothing new for impact.
- `docs/autonomy.md`: updated.
  - The `careful` and `steady` scope lines get "except an impact box (below)".
  - A new "Impact boxes" subsection says the exception comes from the stop cases and the `braid` skill's "After the merge". It also says the shipped presets' own `scope` row still reads "the goal or a Completion box changes". It doesn't claim the preset text carries the exception.
- `docs/agents-md.md`: new.
- CLI help (`src/cli.ts`): unchanged. 0124/A already updated the `check` line, and no command changed.

Internal:
- `docs/braids-format.md`: updated. The `report.md` section describes `## Impact`: its form, where the areas come from, and the goal report's total. The check's scope was already described by 0124/A.
- `docs/decisions.md`: updated. D0124.2 (impact per strand, summed into boxes, the search, data care, no new entity), D0124.3 (impact boxes are routine; data, security and outward stay with the user; presets unchanged) and D0124.4 (areas in `AGENTS.md`, the checklist page).
- `docs/roadmap.md`: updated, with a "changes know their impact (braid 0124, built)" line.
- `docs/development.md`, `docs/npm-distribution.md`: unchanged. No build, test or release step changed.

## Impact boxes from the braid's log

- 0124/A's impact (docs: getting-started's `evidence-from` bullet): the coordinator added it to this brief, not as a box (Decided, 2026-12-06 18:10Z). It is handled in `docs/getting-started.md`.
- 0124/B's impact (docs: `docs/autonomy.md`'s `careful` and `steady` text): already in this brief. It is handled in `docs/autonomy.md`, the scope lines and the "Impact boxes" subsection.
- No Completion box was added to the braid for an impact.

Decisions: the impact-box exception is a subsection of its own under the shipped presets in `docs/autonomy.md`, so both scope lines point at one text. `AGENTS.md` got only `## Impact areas`, with a link to the page: every other checklist line was already there.
For later items: for the final PR, `src/braids/presets.ts`'s `scope` rows still read "a Completion box changes" (out of scope for this braid; `docs/autonomy.md` now says so).
Needs the user: process: `AGENTS.md` gets an `## Impact areas` section (the brief allows the edit; the user merges it).

## Impact

- docs: the new page `docs/agents-md.md`, plus README, getting-started, autonomy, braids-format, decisions and roadmap, as listed above.
- affected components: `AGENTS.md`, which every agent working in this repository reads. It gains an `## Impact areas` section that braid-worker's Deliver step 0 reads, and nothing else changes. Searched `rg "AGENTS\.md" test scripts`: only `test/facts.test.ts` writes a stub `AGENTS.md` in a fixture and `scripts/Test-DocsGate.ps1` checks links; neither reads its contents.

## Verified

- Gate: `npm run verify` exit 0 in 19 s, `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1991`. The picker printed `select-tests: no tests, typecheck or build: only docs changed` for 9 changed files, and `npm run verify -- -List` gave the same. I added no tests: no test or code reads the changed docs text.
- The docs gate checks the new page's links. With one link broken by hand (`getting-startedX.md`), `scripts/Test-DocsGate.ps1` reported `broken link in docs/agents-md.md: Cannot find file`; restored after.
- `braid check`: `braids OK: 133 braids, 265 strands`.

## Assumed or not checked

- inferred: each checklist line's "read by" comes from reading the skills and docs named in the table above, not from a run of an agent on a project without that line.
- not checked: the full test suite locally; CI runs it.
