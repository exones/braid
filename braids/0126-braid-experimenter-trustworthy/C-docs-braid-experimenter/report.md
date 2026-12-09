**0126/C: Docs: braid-experimenter**

## What changed

- `docs/getting-started.md`: `braid-experimenter` in the list of skills, and a bullet on what it holds and how it loads (the coordinator's `experiment` label at planning; `braid launch` has the worker and reviewer load it; the general skills hold a pointer).
- `README.md`: the Skills row names the experimenter.
- `docs/braids-format.md`: the `labels` row now says which labels braid and its skills read: `kind:`, `tier:`, `ui`, `experiment` (and what `braid launch` does with it), `ask:<key>`; others are free text.
- `docs/cli.md`: `braid launch` says a worker's and a review's task for an `experiment` item end with the line to use braid-experimenter.
- `docs/decisions.md`: D0126.1 (a separate skill, loaded by the label through `braid launch`, its 15 rules cited from the user's six rules, 0126/A's research with 29 sources, and 19 field lessons); `docs/decisions-history.md`: its dated line in the decision log.

Why: after 0126/B the docs didn't mention the skill or the label (0126/B's report and the coordinator's log entry of 2026-12-04 15:47Z).

Each statement matches the merged code and skill: the launch line is `src/commands/launch.ts` lines 120–122 (worker and review, not research, the item's own labels); the label wording follows `braid/assets/brief.md` line 8; the rule and source counts follow `braid-experimenter/SKILL.md` (rules 1–15) and 0126/A's report (29 sources).

## Docs checked

- Updated: README.md, docs/getting-started.md, docs/cli.md, docs/braids-format.md, docs/decisions.md (and docs/decisions-history.md, its log).
- Unchanged: docs/board.md, docs/autonomy.md (no skill list, no labels), the CLI help (0126/B changed no usage line), docs/development.md, docs/roadmap.md (lists CLI braids up to 0087, not skill-only ones such as 0119 or 0123), docs/npm-distribution.md.

## Open

- None. No merge of main: no conflict reported and no check needs it (0127's rule).

For later items: none
Needs the user: none

## Impact

none: docs only.

## Verified

- Worker gate: `npm run verify` exit 0: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1737`; `select-tests: no tests, typecheck or build: only docs changed` (the picker's suggestion, `npm run verify -- -List`, was no tests; nothing added, since no code, skill or file read at runtime changed).
- The statements match the code: `rg -n experiment src/commands/launch.ts` shows lines 120–122, the condition `role !== "research" && item.brief.labels.includes("experiment")`.

## Assumed or not checked

- inferred: the decision log line's "through the PM" wording: the label was proposed in the plan and approved by the PM with it, per the braid's "Already decided"; I did not read the PM thread.
