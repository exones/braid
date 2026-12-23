In this repository GitHub's CI now runs the test suites, and agents run only the type check on the user's computer, plus at most the one test file they are writing. The user asked for this rule and for the edits to `BRAID.md` and `AGENTS.md` ("Ci rule yes", 2026-12-23).

What changed:

- **`BRAID.md`:** `gate.worker` is `npm run typecheck`. Four lines replace the four on the test picker, the gates, CI and `verify:full`, and are shorter: no agent runs a suite, the one-file exception and its command, the draft PR (opened early, marked ready by the worker before its final report) and batched fixes, and what stays (green CI before any merge, live checks, `verify:full` only when the user asks, a quiet moment agreed with the PM for measurements).
- **Docs updated:** `AGENTS.md`, `README.md` (Contributing), `docs/development.md` (setup, "Running the CLI" with the commands for one Node.js test file and one Pester file, "The gates", the picker, "Contributing"), `docs/getting-started.md` ("Two gates"), `docs/cli.md` (the `braid gate --` example runs one test file), `docs/roadmap.md`.
- **Decisions:** new row D0192.2 and its dated line. D0087.1, D0087.2 and D0123.1 carry the change; their former rows are under "Former wording" in the history.
- **Docs checked, unchanged:** `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/npm-distribution.md` and the CLI's help text describe the gate in general or what CI runs, and stay true.

No local test ran for this strand: the user stopped them on this computer. CI on the PR is the test proof.

## Where a skill's text contradicts the rule

Read for gates and tests: every file under `.agents/skills/`. No skill was changed.

| File and line | What it says | Against the rule |
| --- | --- | --- |
| `braid-worker/SKILL.md:54` | "Run focused tests while you work." | More than the one file being worked on. Its test picker part applies only "where `BRAID.md` says a test picker only suggests", which it no longer does. |
| `braid-worker/SKILL.md:45` | `braid gate -- <command>` for "another full test suite or build" | Reads as if a worker may run a full suite; the build part fits. |
| `braid-worker/SKILL.md:67` | the report includes "the gate's output with its test counts" | The type check has no test counts. |
| `braid-worker/SKILL.md:23` | "Before trusting a gate, probe or 'green'", see that it "fails on a known bad case" | For a test, possible locally only within the one file the worker runs. |
| `braid-worker/SKILL.md:24` and `braid/assets/brief.md:54` | the proof for simple code: "new test X fails before the change and passes after" | Possible only when X is in the one file the worker runs; otherwise CI shows the pass only. |
| `braid/assets/brief.md:68` | "the gate's output in report.md's Verified section, with the test counts" | Same: no test counts. |
| `braid-reviewer/SKILL.md:45` | the reviewer may run "the gate or targeted tests" to confirm a suspicion | A reviewer runs no chosen tests here; the gate (the type check) is fine. |
| `braid-worker/SKILL.md:69` | the PR is opened at "Deliver", with no draft and no step that marks it ready | Here it opens early as a draft, and the worker runs `gh pr ready` before its final report. Line 70 fits: the worker reads the checks once, ends its run, and the coordinator waits for CI. |
| `braid-reviewer/SKILL.md:31` and `braid-pm/SKILL.md:120` | "re-run at least one claim" under Verified | Fits only when the claim isn't a test run; for that one, read CI's log. |

## Remaining hits of the search

The command is the first line under Verified. What is left in the docs:

- `BRAID.md`, `AGENTS.md`, `docs/development.md` ("The gates", "Which tests the quick gate runs", "Contributing"), D0087.1, D0087.2, D0123.1, D0192.2 and `docs/roadmap.md`: the new rule, or the tools a person may use.
- `docs/development.md` ("Continuous integration"), `docs/npm-distribution.md`, D58, D85, D0078.4 and the workflows: what CI runs. The plan-only check they name (`Test-PlanDocs.ps1`) is a docs check, not a test suite.
- `docs/cli.md`, `docs/braids-format.md`, D-gate-slots, D0192.1: `braid gate` and the brief's gate box, for any project.
- `docs/agents-md.md:10`: "a worker runs focused tests while it works" is advice for writing any project's `AGENTS.md` and follows the skill; it doesn't state this repository's rule.
- `scripts/Select-Tests.ps1:10`: the comment "the worker decides which tests to run" is out of this strand's scope (below).
- Left out of the search: `braids/`, `epics/`, `archive/` and the decision history, which are records. Briefs written before today can still name `npm run verify` in a proof line; `BRAID.md` wins.

For later items: the skill lines in the table; the comment in `scripts/Select-Tests.ps1:10`; `npm run test -- <wrong file name>` runs every suite instead of failing (`scripts/Test-Node.ps1`), which matters more now that it is the one local test command (0192/C edits local test runs and could take it); the docs link check used to run in the worker's gate and now shows a broken link only in CI, so the user may want to allow `scripts/Test-DocsGate.ps1` locally, which runs no tests.
Needs the user: process: the PR changes `BRAID.md` and `AGENTS.md`, which the user asked for; the user merges it with the braid.

## Impact

- components: every agent that reads this repository's `BRAID.md`; `braid gate` here runs the type check. Readers of the value `gate.worker`: `src/commands/gate.ts` and the readiness check, which take any command.
- docs: the files listed above.
- client communication: running coordinators and PMs of this repository need the new rule after the merge into `main`.

## Verified

- No doc still tells an agent to run a suite or a chosen set of test files here: `git grep -n -i -E "npm run verify|npm run test|quick gate|worker gate|test picker|gate\.worker|full suite|verify:full|focused test|node --test|Test-Pester"` over the Markdown, PowerShell, TypeScript and YAML files, the hits explained above.
- The worker gate: `braid gate` ran `npm run typecheck` (`tsc` for the CLI and for the board's web app), exit 0, after the merge of the braid branch (with `main` in it) too. No tests in it.
- The briefs and the front matter read: `braid check`, exit 0, "braids OK: 182 braids, 355 strands".
- A wrong file name runs every suite: read in `scripts/Test-Node.ps1`, which adds `test` when no argument is an existing path.

- One Pester file: read in `scripts/Test-Pester.ps1`, whose `-Path` replaces the default `test/pester`.
- `main`'s new text, merged with the braid branch, brought no line that tells an agent to run tests locally: the same search over the lines the merge added.

## Assumed or not checked

- assumed: the test suites and the docs link check pass; no local test ran, CI on the PR's head shows it.
- inferred: `braid gate -- npm run test -- test/<file>` runs that one file, from `scripts/Test-Node.ps1` and `docs/cli.md`; neither it nor the Pester command was run, because of the stop on local tests.
- assumed: a CI run takes 20 to 35 minutes, the brief's figure.
