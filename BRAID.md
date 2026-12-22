---
gate:
  worker: npm run verify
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
- `gate.worker` is the quick gate a worker runs before any PR it opens, a strand's into its braid branch or a story's into `main`: `npm run verify`. Its [test picker only suggests](docs/development.md#which-tests-the-quick-gate-runs): the worker lists the suggestion first (`npm run verify -- -List`), starts from it, adds the tests its change reaches beyond imports (tests that spawn the built CLI, files read at runtime such as `BRAID.md`, shared data or formats), drops clear misses, runs that set (`npm run verify -- -Tests <files>`) and names in its report what it added or dropped and why. A worker never runs the full suite locally, also when a shared file makes the suggestion every test: CI runs the full suite on every PR and is waited on before any merge. The quick gate usually takes about 2 minutes for a leaf module and 8 to 10 for a hub such as `src/braids/store.ts`.
- `gate.braid` is `none`: a braid branch's PR into `main` runs no local gate; CI runs the full suite on it.
- CI (`ci.checks`) is waited on for every PR, a strand's and one into `main`: review findings go back to the worker together with the CI result, and nothing merges before the checks are green.
- Every test locally, only on request or before a release: `npm run verify:full`.
- Past epics are in `epics/` (read-only); those before 006 are in the Git tag `archive/process-v1`.
- The braid skills are developed here in `.agents/skills/`. Other projects get them through `scripts/Install-Skills.ps1`.
