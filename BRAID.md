---
gate:
  worker: npm run typecheck
  braid: none
main: main
ci:
  checks: [verify (ubuntu-latest), verify (windows-latest)]
  braids-only: .github/workflows/ci.yml
autonomy: steady
limits:
  handoff-context: 190000
  session: 2% left
  weekly: 2% left
run: npm run build, then node dist/cli.js --help (a CLI; no UI)
docs:
  update: both
  public:
    - README.md
    - docs/getting-started.md
    - docs/cli.md
    - docs/board.md
    - docs/autonomy.md
    - "the CLI's help text (src/cli.ts and the commands' usage lines)"
  internal:
    - docs/development.md
    - docs/decisions.md
    - docs/braids-format.md
    - docs/roadmap.md
    - docs/npm-distribution.md
models:
  coordinator: Claude_Everix / claude-opus-5-6 / effort=medium
  worker:
    story: Claude_Everix / claude-sonnet-5-6 / effort=medium
    task: Claude_Everix / claude-sonnet-5-6 / effort=medium
    spike: Claude_Everix / claude-opus-5-6 / effort=medium (follows braid-researcher's Method)
    L: Claude_Everix / claude-opus-5-6 / effort=medium (tier L items, including spikes)
  reviewer: cursor / grok-4.6 / effort=high, fastMode=false; skill braid-reviewer
  researcher: Claude_Everix / claude-opus-5-6 / effort=medium; skill braid-researcher
  steering:
    first: Claude_Everix / claude-haiku-5-5 / effort=low
    fallback: codex / gpt-6-luna / effort=low
---

# braid for braid agents

- Read installed skills; don't edit them. Documented setup may install/reuse the shared Node.js toolchain. Tests use temporary skill destinations and toolchain stores, never the real installations.
- Items are braids in `braids/`, kept with the installed `braid` CLI ([format](docs/braids-format.md)). Edit briefs and reports directly, then run `braid check`.
- Project facts and hard limits are in [AGENTS.md](AGENTS.md).
- CI runs the tests, this computer doesn't. `gate.worker` is only the type check; the proof is CI's full suite on the PR's final code, and nothing merges before both `ci.checks` are green on it. `gate.braid` is `none` for the same reason.
- Workers, reviewers and live checkers run no test suite and no chosen set of test files here. While writing, a worker may run the one test file it works on, one at a time: `npm run build`, then `braid gate -- npm run test -- test/<file>` (in PowerShell write each `--` as `'--'`). Check the file name: a wrong one runs every test.
- Open a draft PR early, push, and read CI's result (`gh pr checks <pr>`, a failed job's log with `gh run view <run-id> --log-failed`). A run takes about 20 to 35 minutes, so batch fixes; review findings go back to the worker together with the CI result.
- Live checks of the product stay. A speed measurement, or a fault that shows only on this computer, needs a quiet moment agreed with the PM. `npm run verify:full` runs here only when the user asks.
- Past epics are in `epics/` (read-only); those before 006 are in the Git tag `archive/process-v1`.
- The braid skills are developed here in `.agents/skills/`. Other projects get them through `scripts/Install-Skills.ps1`.
