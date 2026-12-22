---
id: '0091'
title: "Checks in code for logs and evidence"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0090']
delivery: epic
autonomy: free
related: ['0090']
---

## Goal

Programme pm/autonomous-dev-machine, row P42, from the user (2026-11-30). Follows 0090 (P41, Done, merged at b625430). Kept to the minimum on purpose: braid checks only what it can check deterministically, the shape of the brief and of the report. Whether a claim is true can't be proved by code; that stays with 0090's rules, the reviewer and the PM's live check.

The user, 2026-11-30: "this report lint is really fuzzy and it's not proving anything. Stale log is interesting but it can be misleading because it could be just not pushed. So I would really reduce to the minimum ... the only one worth doing is checking the report and the brief, which contains the definition of done as well as how to prove it."

Two checks, nothing else:

1. **`braid check`, the brief.** Each Completion box of a braid or strand brief is followed directly by its `Proof:` line. A box without one is an error naming the brief file, the line and the box's text.
2. **`braid accept`, the report.** It refuses a `report.md` without the level-two headings `## Verified` and `## Assumed or not checked`, naming what is missing.

Older items are exempt (see "Older items" below), so nothing written before 0090 fails.

## Start here

- [0090's brief](../0090-agents-keep-a-running-log-and-back-their/brief.md), "The markers": the exact text both checks read. [0090's report](../0090-agents-keep-a-running-log-and-back-their/report.md) and [background.md](../0090-agents-keep-a-running-log-and-back-their/background.md) for why.
- `docs/braids-format.md`, "Completion boxes and proof lines" and "report.md": the markers as documented.
- `src/braids/check.ts` (`checkBraids`, `checkBrief`): where the proof-line check goes; it already collects `<file>: <message>` errors without stopping at the first.
- `src/commands/done.ts`: `openBoxes` (how boxes are recognised under `## Completion`) and the acceptance checks (`at(...report.md)`, "no report.md at …"): where the report check goes, next to the report's existence check.
- `src/braids/brief.ts`: how `## ` sections are split (headings inside code fences don't count); reuse it rather than a new parser.
- `test/done.test.ts` and the `braid check` tests: where the new tests go.

## The markers (from 0090, exact)

- **Proof line.** Under `## Completion`, every box (a line `- [ ] ` or `- [x] `; `[X]` counts as ticked, as elsewhere) is followed directly by a line indented two spaces more than the box that starts with `Proof:`. A full proof design continues on further lines indented two spaces; those are never checked beyond the first line. Only `## Completion` is checked: the older `## Acceptance` and `## Definition of done` sections are pre-0090 by definition.
- **Report sections.** `report.md` has a level-two heading `## Verified` and a level-two heading `## Assumed or not checked`, exactly so (headings inside code fences don't count). `## Assumed or not checked` may hold the single line `none`.

## Older items

Decided by the coordinator, logged as `Decided:` (cheap to reverse):

- Both checks apply only to braids numbered **0091 or higher**, and to their strands (a strand goes by its braid's number). Everything numbered below is never checked, whatever its status, so 0085, 0086 and the other open braids planned before 0090 keep passing.
- The cutoff is a constant in the code, overridable per project by an optional `BRAID.md` front-matter key `evidence-from: <4-digit number>` (the first braid number the checks apply to). Reason: braid runs in other projects with their own numbering; a project already past 0091 would otherwise fail on every brief written before 0090. Older CLIs ignore the key (BRAID.md keys are read loosely, not validated against a list). An invalid value is a `braid check` error on `BRAID.md`. This project's `BRAID.md` is not changed.
- Each error message says why the item is checked, e.g. `braids/0092-x/brief.md: line 41: Completion box has no Proof: line on the next line: "The gate passes" (checked from braid 0091; set evidence-from in BRAID.md to move the cutoff)`.
- Rejected: a cutoff by creation date (needs git history per brief; a shallow CI clone dates every brief to one commit), a new brief front-matter field or format version (older CLIs reject unknown brief keys, so it breaks the board and `braid check` of an older install), and checking only items not yet Done (in-flight 0085 and 0086 strands would fail).

## Already decided

- One story, one worker, one PR into `main`; no strands (the user: "each of them could be braided without strands ... run those two, but don't create strands"). The coordinator and a separate reviewer still run.
- Minimum only (the user): no lint over report words, no stale-log flag, no gate or fingerprint checks.
- 0090's markers exactly as merged; no new markers.
- The report check is in `braid accept` only, not in `braid check`: a report is written at the end, so a missing section only matters at acceptance. `braid accept --merge` and `--preset` get it for free, since they run the same checks.
- Under `## Verified` and `## Assumed or not checked` the check only looks for the two headings and that each section is not empty (at least one non-blank line before the next `## ` heading or the end). It never judges what the entries say.
- A strand's `report.md` and a braid's final `report.md` are checked the same way, at the PR's head, as `braid accept` already reads them.
- Related: 0090 (Done) defined the markers. 0086 and 0089 (held) touch board code, not `braid check` or `braid accept`; no overlap expected. If one appears, the worker says so.

## Out of scope

- Any other lint: report wording, the log, logs not pushed, the gate, readiness tables, `run/` files.
- The board: it shows no new state for these checks.
- Editing older briefs, reports or logs; changing this project's `BRAID.md`; skill text (the skills already state the markers; a skill line about the check, if wanted, is a later item the user approves).

## Failure modes and regression tests

- An older brief fails: tests with a braid below the cutoff that has boxes and no proof lines (passes) and the same at 0091 (fails); and `braid check` on this repository passes.
- A proof design line is mistaken for the proof line, or a blank line between box and proof is accepted: the proof must be the very next line. Test both.
- A heading in a code fence counts: a report whose only `## Verified` is inside a fence is refused.
- `## Verified` written as `### Verified` or `## Verified claims` is refused (exact headings).
- A strand of an old braid on a branch: goes by its braid's number. Test a strand id.
- An invalid `evidence-from` value: an error on `BRAID.md`, not a crash.

## Plan

1. `src/braids/brief.ts`: export a line walker that marks each line's `## ` section and code fences, and build `parseSections` on it.
2. New `src/braids/evidence.ts`: the cutoff (`0091`, `evidence-from` from `BRAID.md`), `missingProofs(brief)` with line numbers (fenced example boxes under Completion are not boxes) and `reportProblems(report)`.
3. `braid check` (`check.ts`) reports missing proof lines from the cutoff and an invalid `evidence-from`; `braid accept` (`done.ts`) refuses on the report at the PR's head, and refuses an invalid `evidence-from`.
4. Tests in `test/evidence.test.ts` (check, the pure parts, accept), the gate, `braid check`.
5. Docs: `docs/braids-format.md`, `docs/cli.md`, `docs/getting-started.md` (BRAID.md keys), CLI help, D0091.1 in `docs/decisions.md` and `docs/decisions-history.md`.

1. A small pure function per check, near what it checks: Completion boxes without a proof line (from the brief's text, with line numbers), and the report's missing headings or empty sections. The cutoff (constant, plus `evidence-from` from `BRAID.md`) in one place both use.
2. `braid check` calls the first for each braid and strand brief from the cutoff; `braid accept` calls the second at the PR's head, next to the "no report.md" check, refusing with `<id> not accepted: report.md at <sha> lacks ## Assumed or not checked; nothing changed` (or both, or the empty one).
3. Tests (unit and command), the gate, `braid check`.
4. Docs: one line each in `docs/braids-format.md` ("Completion boxes and proof lines": `braid check` reports a box without one, from braid 0091 or `evidence-from`; "report.md": `braid accept` refuses without the two headings; the `braid check` and `braid accept` command lines; the `evidence-from` key wherever BRAID.md keys are listed) and a `D0091.1` row in `docs/decisions.md` with its line in `docs/decisions-history.md` (the checks, the cutoff and why). Check the CLI help for `check` and `accept`.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

Simple code: each proof is one line.

- [x] `braid check` reports each Completion box without a `Proof:` line on the next line, naming the brief file, the line and the box, for braids from the cutoff and their strands; briefs below it are not checked
  Proof: new tests (a box without proof at 0091 fails, the same at 0090 passes, a strand of 0091, a blank line in between, a design line only) fail before the change and pass after.
- [x] `braid accept` refuses a report.md without `## Verified` or `## Assumed or not checked`, or with either section empty, naming what is missing, from the cutoff; `none` alone passes
  Proof: new tests (each heading missing, both missing, a fenced heading, `### Verified`, an empty section, `none` passes, a braid below the cutoff passes) fail before the change and pass after.
- [x] The cutoff is braid 0091, overridable by `evidence-from` in BRAID.md; an invalid value is a `braid check` error
  Proof: tests for the default, an override and an invalid value; `braid check` on this repository prints `braids OK`.
- [x] `docs/braids-format.md` and the CLI help say what each check does and the cutoff, and `docs/decisions.md` has D0091.1 with its history line
  Proof: the diff of those files; report.md lists each doc from BRAID.md `docs` as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output summary (test counts, duration) in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the `## Verified` and `## Assumed or not checked` sections
  Proof: report.md in the PR; this PR's own `braid accept` runs the new report check on it.
