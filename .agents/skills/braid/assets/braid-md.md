---
gate:
  worker: <command a worker runs before any PR it opens, from the repository root>
  braid: <command run before a braid branch's PR into main, or none to rely on CI>
main: main
ci:
  checks: [<the check names that must be green>]
  braids-only: "<optional: the workflow file that runs only a docs check on a PR that changes only braids/ (https://github.com/exones/braid/blob/main/docs/ci-plan-only.md), or none>"
review-bots: "<optional: review bots, for example [coderabbitai]>"
reviewer-with-bots: "<optional: always (the default) or L-only>"
merge-gate: "<optional: for example python gate.py --pr <pr> --sha <sha>>"
merge-gate-on: "<optional: [strand, main] (default), [main] or [strand]>"
autonomy: "<optional: steady, free or the project's own preset; steady if absent>"
scratch: "<optional: where agents put what isn't part of a change, like ~/scratch or temp; ~/.braid/scratch if absent>"
clean-sweep: "<optional: on lets the board run braid clean --yes every hour; off if absent>"
pm:
  context-reset: "<optional: hours between the PM's context resets, for example 12h; 24h if absent>"
run: <optional: command that starts the app locally for manual or UI checks, and its URL if it serves one>
docs:
  update: <optional: strand, braid, both or on-demand; braid if absent>
  public:
    - README.md
    - <docs for the project's users, for example docs/getting-started.md, help text>
  internal:
    - <docs for its developers, for example docs/development.md, the decisions record>
models:
  coordinator: <provider / model / options>
  worker:
    story: <provider / model / options>
    task: <provider / model / options>
    spike: <provider / model / options>
    L: <provider / model / options; optional tier key, also S: or M:>
  reviewer: <provider / model / options>; skill braid-reviewer
  researcher: <provider / model / options>; skill braid-researcher
  steering:
    first: <provider / model / options>; the board's pause thread, cheap and low effort
    fallback: <provider / model / options>; another provider, for when `first`'s is over its threshold
---

# <project> for braid agents

- Items are braids in `braids/`, kept with the `braid` CLI. Edit briefs and reports, then run `braid check`.
- `gate`: `worker` runs before every PR a worker opens (a strand's into its braid branch, a story's into `main`), `braid` before a braid branch's PR into `main` (`none`: CI is the evidence). Say in the body how long the worker gate usually takes, and how to run every test locally on request.
- `ci`: `checks` is a list of names, `all` (every reported check) or `none` (no hosted CI; the gate is the evidence). `braids-only` is the workflow file where a PR that changes only `braids/` (a plan) runs a docs check instead of the full CI, or `none` if the project chose not to; any value stops the skill's one-time note about it. Recipe: [plan-only CI](https://github.com/exones/braid/blob/main/docs/ci-plan-only.md).
- Partial CI: say if braid-branch PRs get fewer checks, for example "Strand PRs get only path checks."
- `review-bots`: their checks go in `ci`; the braid's owner weighs their comments like the reviewer's. `reviewer-with-bots` is no longer read: every change has a reviewer.
- `merge-gate`: a command `braid accept --merge` runs before each merge (`<pr>`, `<sha>`); exit 0 merges. `merge-gate-on`: where it runs.
- How to build and test the project (runtime version, focused test commands, a per-worktree folder for caches other builds clean, such as NuGet or Gradle) belongs in `AGENTS.md` (or `CLAUDE.md`), the file the agent's harness loads; `BRAID.md` holds braid's own settings.
- Path stops go in `AGENTS.md`, for example "`billing/**`: ask before merging".
- `autonomy`: the [preset](https://github.com/exones/braid/blob/main/docs/autonomy.md) braids run on: `steady` (the default: the user decides what is expensive to change later, and merges), `free` (the agents do, except what is always the user's) or the project's own; a merging preset needs `ci` a list or `all`.
- `docs`: the docs braid keeps true, `public` and `internal` (default `README.md`, `docs/`); `update`: `strand`, `braid` (default), `both` or `on-demand`.
- `pm` → `context-reset`: no skill reads it any more; the board asks a PM or an owner for a hand-off when its thread gets long.
- `models`: `provider / model-id / key=value, ...`, as T3's `orchestrator_capabilities` lists them. A tier key (`S`, `M`, `L`) wins over a kind key (`story`, `task`, `spike`), then the plain `<role>`. `skill <name>` names a skill to use.
- Real user data: <where the app keeps it>; agents never touch it.
- Hard limits: <anything agents must never do here, for example publish, touch production, edit generated files>
- Conventions: <commit style, code layout, test location, anything project-specific>
