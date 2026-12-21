# Report 0112: Plan-only PRs run a docs check only

## What changed

- `scripts/Test-PlanDocs.ps1` (new): `braid check` from the compiled CLI plus the offline link check (`scripts/check-markdown-links.mjs`) on the changed `braids/`/`epics/` Markdown (PR diff against its base). Exit 1, naming each problem.
- `.github/workflows/ci.yml`: on the fast path (D58) the `verify` jobs run setup-node, `npm ci`, `tsc -p tsconfig.build.json` and that script instead of nothing; the full-suite steps and the fast-path decision are unchanged, and the job names are the same.
- `.agents/skills/braid/SKILL.md` (asked for in the item): Plan step 6 says a plan-only commit or PR needs only the docs check, never the gate.
- Docs: `docs/development.md` (CI paragraph), D0112.1 in `docs/decisions.md` and its line in `docs/decisions-history.md`.

Why: the fast path checked nothing, so a broken link or bad brief in a plan surfaced only on the next full run, and coordinators ran the multi-minute gate on plans.

## Docs checked

Updated: `docs/development.md`, `docs/decisions.md`, `docs/decisions-history.md`, the braid skill. Unchanged (not made untrue): `README.md`, `docs/getting-started.md`, `docs/cli.md` (no command changed), `docs/board.md`, `docs/autonomy.md`, the CLI help text, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Verified

- Docs check fails on a broken link and passes once fixed: log entry Measured, 2026-12-03 (local run: exit 1 naming `nope.md`, then exit 0).
- Plan-only PR runs only the docs check, both required checks pass quickly: run https://github.com/exones/braid/actions/runs/47112000033 (head 32c50136, braids-only commit). Durations: ubuntu 22 s (13:04:54 to 13:05:16), windows 51 s (13:04:54 to 13:05:45). Steps that ran: Set up job, Checkout, Decide fast path, Setup Node.js 26 (docs check), Install dependencies (docs check), Docs check (`braid check: ok`, `links: 2 files, 0 problems`, `plan-docs: passed`), post steps. Skipped: Require PowerShell, Require Pester, Put TEMP on D:, Setup Node.js 26, Install dependencies, `Verify` (`npm run verify:full`), Upload packed tarball.
- Any other change still runs the full suite, and the gate passes: run https://github.com/exones/braid/actions/runs/47109719588 (head d7e8adb; the previous head d96fe71 had failed, so the full suite ran). Both `Verify` steps ran `npm run verify:full` and passed: ubuntu 4 m 02 s (12:51:23 to 12:55:25; Pester 105 passed, 2 skipped, 0 failed; node tests 1045, 1043 pass, 0 fail), windows 13 m 04 s (12:51:23 to 13:04:27; Pester 107 passed; node tests 1045, 1044 pass, 0 fail). The workflow edit is in that diff, outside `braids/`.
- `braid check` and `scripts/Test-DocsGate.ps1` pass locally on the final tree (`braids OK: 101 braids`, `docs-gate: passed`).

## Assumed or not checked

- assumed: no Pester test for `Test-PlanDocs.ps1` itself; its failing and passing cases were run by hand (log) and by CI on a real PR, not pinned in a suite.
- inferred: the docs-check job time is mostly `npm ci` plus `tsc` (steps took about 20 s on ubuntu, about 50 s on windows in total), not measured per step.
- not checked: a PR that mixes a code change and `braids/` takes the full path by the unchanged D58 rule (read from the workflow, not run separately; the full-suite run above covers a mixed diff).

## Impact

- The `verify (ubuntu-latest)` and `verify (windows-latest)` checks: names unchanged, still always report; `braid accept`, `braid wait` and branch protection read them as before. On the fast path they now also fail for a broken link or an invalid brief in the changed files, which a plan-only PR could not do before. Every other path runs exactly as before.
- Anyone reading D58: its "passes in seconds" is now about 22 to 51 s with the docs check.

For later items: none.
Needs the user: none.
