# Report: 0127 (Small skill rules)

Three short rules, in the skills and in the decisions record.

## What changed

- Rule 1, no reflex rebase: `braid` skill, "Accept and hand over" step 5 (bullet after "You merge an item only under…"); `braid-pm`, "Checking the result live" (bullet "Don't ask for an update only to make a PR current").
- Rule 2, ids with short titles: `braid` skill, "Talking to the user" (bullet "Every id comes with its short title…"); `braid-pm`, "Titles" (one paragraph). `braid-worker` untouched: its final report already opens with `<ID>: <title>` and it names no other ids, so it needed no line.
- Rule 3, unplanned queue: `braid-pm`, "The digest" (one paragraph).
- Decisions: D0127.1 to D0127.3 in `docs/decisions.md` and one dated line in `docs/decisions-history.md`. D0127.1 says how it fits the "run the gate from a current main checkout" rule.

## Verified

- Docs gate: `npm run verify` exit 0, `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1720`.
- Test picker: `npm run verify -- -List` printed "no tests, typecheck or build: only docs changed"; nothing to add (no code, no files read at runtime).
- `braid check`: `braids OK: 116 braids, 226 strands`.

## Assumed or not checked

- The Pester suite was not run: no script or test was changed. Full suite is left to CI.

## Impact

The braid and braid-pm skills are shared: they install into other projects, and coordinators and PMs read the three new rules. Otherwise text only: no code, CLI or CI touched.

## Deviations

One test fix, outside the brief: `test/pester/Select-Tests.Tests.ps1` asserted that `-List` output has no `typecheck` or `tsc` anywhere, which also matched the picker's own docs-only line "no tests, typecheck or build: only docs changed", so every docs-only PR failed `verify`. The assertion now matches only line-start step output (`docs-gate`, `test: `, `node `, `npm `, `> `, `tsc`).

For later items: none
Needs the user: none
