---
id: '0100/G'
title: "A command with a <name> in BRAID.md is no placeholder"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0100/E']
order: 37
---

## Goal

`braid check` and the "not ready" lines accept a BRAID.md whose commands hold a part an agent fills in, such as `--filter <name>`, and still refuse what braid's own template leaves unfilled. Without this, a correctly set up project is refused, in its CI too.

Expected size: about 60 lines in 4 files.

## Start here

- `src/braids/braid-md.ts`: `PLACEHOLDER` and `placeholders()`; a `<…>` anywhere in a value counts today, with an exception for `<pr>` and `<sha>` in `merge-gate`.
- `src/commands/init.ts`: `missing()` and the filling use the same function.
- `.agents/skills/braid/assets/braid-md.md`: the front matter with every form the template writes.
- `test/init-models.test.ts`: "with braids/, BRAID.md and each required key must be there" holds the accepted and refused lines.

## Change

- A placeholder is only: a value or list item that is nothing but one `<…>` (quotes and a list's brackets aside; in `models`, what follows the `;` aside), or a placeholder text the packaged template itself writes, wherever it is left. Any other `<…>` inside a value is part of a command. The `merge-gate` exception goes if the rule makes it unnecessary.
- Texts that say "a `<…>` left in its front matter" (the help text in `src/cli.ts`, `docs/cli.md`, `docs/getting-started.md`, the comments) say what counts now.
- Shared: `placeholders()`, used by `braid check`, `braid init`, the board's and `braid launch`'s "not ready" lines.

## Already decided

- Found by the PM on 2026-12-24 in a real project. Lines of the same shape, for the test: `test: "dotnet test src/App.sln --filter <name>"` and `run: "dotnet run; live checks: pwsh scripts/check.ps1 <flow>, see docs/development.md"`. Read in the code: both are refused today.
- The test's line `run: npm start -- <port>` is accepted from now on; it moves from the refused lines to the accepted ones.

## Completion

- [x] `braid check` accepts the two lines above and `run: npm start -- <port>`, and `braid init` doesn't list them as still to fill in
  Proof: a test with exactly these lines, which fails before the change; CI.
- [x] Every placeholder the packaged template writes is still refused by name
  Proof: a test that reads the packaged template and leaves one placeholder in at a time, so a new form in the template is covered too; CI.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `placeholders()`: a value or list item that is only one `<…>`, or a text of the packaged template (read from it) anywhere; drop the `merge-gate` exception.
2. Tests in test/init-models.test.ts: the three command lines, and one template placeholder at a time.
3. Update the help text, docs and decisions; type check; PR.
