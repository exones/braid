# 0119 Skills are self-contained: report

## What changed

- The docs gate (`scripts/Test-DocsGate.ps1`) already rejected markdown links that leave a skill's folder. It now also rejects a backticked path in a skill starting with `docs/`, `src/`, `scripts/`, `test/` or `../../`; the bare `docs/` (the target project's own) is the allow-list. This is why `docs/braids-format.md` slipped through: the old check saw links only.
- The check runs in CI on every PR that can change a skill: the gate is part of `npm run verify` (`scripts/Verify.ps1`), which the CI verify checks run. CI's fast path ("Docs check" step, `.github/workflows/ci.yml`) runs only `Test-PlanDocs.ps1`, not the gate, but it is taken only when a PR changes nothing outside `braids/` and `epics/`, so it can't carry a skill change. Deviation from the brief's wording (item 4 expected the gate on that fast path): I left the workflow alone.
- Sweep, 7 hits with their fixes:
  - `braid-pm/SKILL.md` (plan fields in `docs/braids-format.md`): now links the new `braid-pm/references/plan-format.md`. The field list moved there from `docs/braids-format.md`, which now links to it, so the skill file is the single source.
  - `braid/assets/brief.md` (`docs/braids-format.md`): "The format is in `braid help`."
  - `braid/references/limits.md` (`docs/cli.md`, `docs/board.md`): points to `braid help limits` and `braid help resume`.
  - `braid/references/setup.md` (`docs/getting-started.md`): public GitHub link.
  - `braid/assets/braid-md.md` (`docs/getting-started.md`, `docs/ci-plan-only.md`, three places): public GitHub links.
- `D0119.1` in `docs/decisions.md` and its line in `docs/decisions-history.md`; `docs/development.md` describes the new check.

## Fix round 1 (review of 9d95bdb8)

- The gate also checks each word of a backticked span (so `braid/SKILL.md`'s command with `scripts/Test-PlanDocs.ps1` is caught; that clause is removed, `braid check --changed <base>` is the portable form) and flags decision ids (`D104`, `D0113.1`, `D117`, `D0118.1`) in skills; the ids are removed or replaced by their reason in a few words. Pester case added for both.
- `braid/assets/brief.md` now says the template is the format and `braid check` validates it; `limits.md` says `braid help` lists the two commands.
- Left as a leftover (suggestion 4 of the review, restated state values in `braid-pm/SKILL.md`, `braid-pm/assets/plan.md` and the `src/braids/plan.ts` comment), with the review's suggestion 3 ("Only these") untouched.

## Validation

See Verified.

## Docs

Updated: `docs/development.md`, `docs/braids-format.md` (Plan files points to the skill file), decisions and history. D29's wording (links only) still holds.

## Impact

`scripts/Test-DocsGate.ps1` runs for every PR (verify, CI "Docs check"); a skill now fails it if it names a repository-only path in backticks. Users of `docs/braids-format.md` "Plan files": the field bullets are now in the skill file, linked from there. Other users: none.

## Verified

- Gate before the fixes: `pwsh -NoProfile -File scripts/Test-DocsGate.ps1` failed with the 7 hits above (output listed each, with the skill file and path).
- Gate after: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1680`.
- Pester `test/pester/Test-DocsGate.Tests.ps1`: 18 passed, 0 failed; the new case plants `docs/braids-format.md` and `../../scripts/x.ps1` in a skill (fails) and checks `docs/` and `assets/t.md` pass.
- `braid check`: `braids OK: 110 braids, 222 strands`; `Test-PlanDocs.ps1`: `plan-docs: passed`; link check (inside the gate and Test-PlanDocs): `links: 1007 files, 0 problems`.
- Sweep after the change: the gate's backtick and link check finds nothing in `.agents/skills/`.

## Assumed or not checked

- read in `scripts/Verify.ps1:93` and `.github/workflows/ci.yml`: the gate runs in verify; the fast path doesn't run it (see What changed).
- not checked: the full test suite and `npm run verify` (CI runs them).

For later items: none.
Needs the user: none.
