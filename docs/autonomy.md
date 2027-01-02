# Autonomy presets

An autonomy preset says what braid's agents decide by themselves in a braid and what they bring to you. It is one short Markdown file you can read and edit in a minute. A braid names the preset it runs on; `braid autonomy <number>` prints it.

This page describes the file format, where presets come from and the three presets braid ships. How the agents act on a preset (merging, starting the next item, deciding and logging stop cases, telling you their decisions) is in the braid skill's [autonomy reference](../.agents/skills/braid/references/autonomy.md) and its [stop cases](../.agents/skills/braid/references/stop-cases.md).

## The format

```markdown
---
name: steady
merge: strands
continue: yes
---
# steady: I look at the result and at the big decisions

| Case | Decide yourself when | Ask me when |
| --- | --- | --- |
| architecture | internal shape: a new module or function, ... | an older CLI, file or habit breaks; ... |
| security, data, outward | never | always |
| ... | ... | ... |

When unsure which column applies: ask.
```

Front matter, in the brief's [front matter subset](braids-format.md#briefmd):

| Key | Value |
| --- | --- |
| `name` | The preset's name: lowercase letters and digits joined by single hyphens. It must match the file name (`steady` in `steady.md`). |
| `merge` | What the coordinator merges by itself: `none`, `strands` (strand PRs into the braid branch) or `all` (also the final PR). |
| `continue` | `yes`: the coordinator starts the next item without waiting for your go. `no`: it waits. |

No other key is allowed.

The body has a `# ` heading, then one table with the columns `Case`, `Decide yourself when` and `Ask me when`, then any free lines (a rule such as "Tier L items: always ask"). The rows are the eight [stop cases](../.agents/skills/braid/references/stop-cases.md): `security`, `dependency`, `architecture`, `data`, `process`, `outward`, `scope` and `quality`. Each case appears in exactly one row; one row may name several, separated by commas. Both columns are filled in every row; "never" and "always" are fine.

The table is guidance for the agents, in your words. braid checks its shape (all eight cases are there, once each) and never its meaning.

## Which preset a braid runs on

1. The braid's own: `autonomy: <name>` in its brief, set with `braid new --autonomy <name>` or `braid edit <number> --autonomy <name>` (`--autonomy none` removes it). Strands have no preset of their own.
2. Otherwise the project's default: `autonomy: <name>` in the front matter of `BRAID.md`.
3. Otherwise `careful`.

A braid's exceptions go in its brief's `## Autonomy` section, in a line or two of free text ("architecture: ask for everything in 0031/B"). braid prints that section and doesn't parse it.

A braid a [programme manager](getting-started.md#the-skills) runs has the `PM-run (thread <id>)` line there. braid reads one thing from it, the PM's thread: the coordinator's "ask" cases then go to the PM with `braid ask --to pm` (and its handovers with `braid handover --to pm`), and reach you only when the PM forwards them, hasn't answered in 20 minutes (60 for a handover; not while the PM's estimate, `braid eta`, is still ahead), or its thread is gone (archived, failed or unknown to T3) ([Requests](board.md#requests)). From 0173 the line says only that and that a story or final PR waits for the PM's go before its merge into `main`; the PM sets no preset on the braids it launches, so they run on the project default.

Two layers stay apart under a PM. The braid's own preset (its brief's, else the project default) says what its coordinator decides and what it asks the PM, and which strands it merges. The programme's autonomy (`autonomy:` in the plan, [below](#what-the-cli-enforces)) says what the PM decides and what it brings to you, and who merges into `main`: while it has `merge: all` the PM has a story or final PR merged after its live check passed and CI is green (`braid accept --merge --programme`); otherwise the merge is yours. The programme's preset never overrides a braid's.

A braid's preset is set only at your request, in the plan you approve or later in chat.

## Where the text comes from

- braid ships `careful`, `steady` and `free` inside the CLI package.
- A project adds its own as `autonomy/<name>.md` at the repository root. A project file with a shipped name replaces the shipped preset in that project.

`braid autonomy --list` names the presets available in the project and marks the default, and `braid autonomy <name>` prints one of them, also before the first braid. Agents read a preset only through `braid autonomy <number>`, never by opening a file, so the shipped presets need no copy in the skills. A change under `autonomy/` is a `process` fact in `braid facts`, so an agent's change to a preset always reaches you.

## `braid autonomy <id>`

The id is a braid number, or a strand id (`0031/B`), which prints its braid's preset.

```text
Preset: steady
Name from: BRAID.md (the project default)
Text from: shipped with braid

---
name: steady
...
When unsure which column applies: ask.

This braid:
architecture: ask for everything in 0031/B
```

`Name from` is `the brief of <number>`, `BRAID.md (the project default)` or `the built-in default`. `Text from` is `shipped with braid`, `autonomy/<name>.md`, or `autonomy/<name>.md (replaces the shipped one)`. `This braid:` appears only when the brief has a `## Autonomy` section. A name that no preset has is an error (exit 1); a broken project file is an error with its file and line (exit 2).

## The base decides

A PR can't loosen the preset it is judged by: `braid autonomy` reads it as `origin/<base>` has it, as last fetched. The base is `main` for a braid number, and the braid branch for a strand id (`main` with `delivery: main`). The preset files, the `BRAID.md` default and the braid's brief come from there, and the output adds `Base: origin/<base>`. When the checkout or the braid's branch says something else, a `Differs here:` line names its preset; it counts once it is on the base. Without that ref (no remote, nothing pushed) the checkout is read.

`braid accept --merge --preset` fetches the PR's base and merges only when both the base's preset and the checkout's allow the merge, so a looser preset waits for the base and a stricter one holds at once.

One gap is left: a goal's braid brief, and a story's, are not on `main` before their own PR into it. Their `autonomy` and `## Autonomy` are then read from the brief that PR brings (the `Base:` line says so); only the preset files and the project default are protected.

## Checks

`braid check` reports as errors:

- a preset file under `autonomy/` with an unknown front matter key or value, a name that doesn't match its file, a missing heading or table, wrong columns, an unknown case, or a case that is missing or repeated;
- `BRAID.md` or a brief naming a preset that doesn't exist.

It warns, without failing, about a preset that lets the agents decide `security`, `data` or `outward`: one whose row for them has "never" under "Ask me when". Every row is yours to write, and a low-stakes project may delegate them; the warning makes sure it is meant. Project files are always checked for it; a shipped preset only when `BRAID.md` or a brief names it.

## The shipped presets

### careful

You decide every stop case and every merge, as braid did before presets.

- `merge: none`, `continue: no`.
- Every case "never" and "always", except `scope`: up to two strands or one prerequisite of tier S or M by itself, logged on the braid and in the next recap; anything more, new tier L work or a change to the goal or a Completion box goes to you, except an impact box (below).
- Tier L items: always ask.

It is the default when neither the brief nor `BRAID.md` names a preset.

### steady

You look at the result and at the big decisions.

- `merge: strands`, `continue: yes`.
- `architecture`: internal shape by itself; anything that breaks an older CLI, file or habit, a new command, storage or process, or a contradiction of [the decisions](decisions.md) goes to you.
- `dependency`: dev-only tools and patch or minor bumps by itself; a new runtime dependency, a major bump, a licence change or a paid service goes to you.
- `scope`: absorbs growth within twice the size and up to two S or M strands; a changed goal or Completion box and new tier L work go to you, except an impact box (below).
- `process`: added or restructured tests and stricter CI by itself; skills, `AGENTS.md`, `CLAUDE.md`, `BRAID.md`, a preset, looser CI and deleted or skipped tests go to you at the final PR.
- `security`, `data`, `outward`: always you.
- `quality`: you, after two fix rounds.
- When unsure which column applies: ask.

### free

The agents decide everything themselves and log it, except security and what can't be taken back.

- `merge: all`, `continue: yes`.
- `security`: always you, before the merge into `main`. For you it includes secrets and tokens, user rights, what a bot may merge, and credentials in logs or on command lines, on top of what the [stop case](../.agents/skills/braid/references/stop-cases.md) means.
- `quality`: you, after two fix rounds.
- `data`: by themselves while nothing can be lost and no released version reads or writes it (test data, a format not released yet); changing, moving or deleting real data and changing a format that a released version uses go to you.
- `outward`: by themselves what stays in the project (branches, pull requests, CI, its own test places); publishing, releasing, deploying and sending messages go to you.
- `dependency`: by themselves while it costs nothing; what costs money goes to you.
- `scope`: the way there, and work the goal needs, by themselves; a changed goal goes to you.
- `process`: added or restructured tests and stricter checks by themselves; loosened, deleted or skipped tests or checks go to you.
- `architecture`: "always, and log it" and "never".

Print any of them in full with `braid autonomy <number>` on a braid that runs on it.

## What the owner and the PM are told

An owner (`braid take`) and a PM (`braid programme take`) read no table, only a few lines. Most of them are the same under every setting:

- **Always yours:** security, changing or deleting real data, a format that a released version uses, anything outside the project (publishing, sending, settings or programs on your computer), spending money, changing the goal, loosening tests or checks, and the first merge of a new programme.
- **Always the agent's:** what is cheap to change later. It is decided and logged.

The setting decides the rest:

| | `steady` | `free`, a single braid | `free`, in a programme |
| --- | --- | --- | --- |
| Expensive to change later | you | the owner, logged | the owner, logged; the PM when it affects other braids |
| The merge into `main` | you | the owner | the PM |

It is set once. The braids of a programme follow the programme, and a braid's own `autonomy` only counts when it is stricter: a `steady` braid in a `free` programme. `careful` counts as `steady`. A project's own preset file is printed as it stands, below the first list. `braid autonomy <number>` and `braid accept --preset` work as described above.

### Impact boxes

Under every preset, a Completion box the coordinator adds because a merged strand's report names an impact (docs, install, upgrade, a client notice), or such an impact added to a closing strand's brief, is routine, not a scope change: the coordinator decides it and logs why, and in a PM-run braid the PM decides. That exception comes from the [stop cases](../.agents/skills/braid/references/stop-cases.md) and the `braid` skill's "After the merge"; the shipped presets' own `scope` row still reads "the goal or a Completion box changes". An impact that touches data, security or anything outward still goes to you.

## Pausing for a provider limit

A pause for a provider's usage limit is not part of a preset: every preset pauses and resumes by itself, since it needs no decision. The running board does it: when a window is down to its threshold it sends each working agent of the braid its pause text by code, counts the replies, and resumes them at the reset plus a buffer, early when usage drops, or on your Resume now; a PM-run braid resumes through its PM, in the PM's order ([the board](board.md#the-board-pauses-and-resumes), D108, D109). The coordinator runs `braid limits` only before a launch and, with a window down to its threshold, launches nothing on that provider, says so once and ends its turn; a PM-run coordinator also tells its PM. Coordinators and PMs follow the board's pause and resume texts and keep no check task and no resume task. Without a running board nothing pauses and you say go on. Two cases are the exception, whatever the preset: a weekly window, where the board marks the braid and lists the limit in the Questions panel until the reset, and a pause that didn't reach everyone (a failed send, or an agent without its `Paused:` line in 10 minutes, so it may still run), where it marks the braid with each silent agent's thread link so you can pause it by hand; the board also tells the PM (or the coordinator). Moving a role to another provider is your edit of `BRAID.md`. A "hold" is separate: it is your request, recorded with `braid hold <number> "<words>"` (`braid pause --hold` does the same) or the board's Hold and cleared by `braid release` (`braid resume` does the same) or the board's Go ([Hold and Go](board.md#hold-and-go)), and a resume after a limit is no go for held work. A hold outlives a limit pause: `braid pause --provider` refuses a held braid, `braid resume --limit` clears only a limit pause, and the board's own limits pause skips a held braid ([the board](board.md#the-board-pauses-and-resumes)). See [the CLI](cli.md#provider-limits) and [decision D90](decisions.md).

## What the CLI enforces

- `braid accept <id> --head <sha> --merge --preset` is a merge the coordinator makes under the braid's preset. `merge: strands` lets it merge a strand's PR, `all` also a story's and a final PR into `main`, `none` nothing; it also refuses when `ci` in `BRAID.md` is `none`, naming the fix (`ci: checks: [<names>]`, or `ci: all`; `ci: []` reads as `all`, the PR's reported checks). Where a workflow skips drafts, `--preset` and `--programme` also refuse while a check of the PR was skipped: it never ran, so the user merges. The refusal names the preset and its `merge` value. A PR into `main` of a braid that is a row (not dropped) of a programme not stopped or done is refused under any preset, naming `--programme`: under a PM that merge is the programme's (0173/C). Without `--preset`, `--merge` is a merge you asked for.
- A programme's autonomy (0173) is `autonomy:` in its plan file, set with `braid programme autonomy <slug> <preset> [--until <time>] [--then <preset>]` or from the programme's card on [the board](board.md#programmes): free until Friday 18:00, then steady. It says what the PM decides itself versus brings to you, and never overrides a braid's own preset. `braid programme autonomy <slug>` and `braid autonomy <number>` of the programme's braid show the preset in force now and when it changes, and `braid programme autonomy <slug>` then prints that preset's text as `origin/main` has it, so the PM reads its table; past the until-time the then-preset runs, else the project default. `braid accept <id> --head <sha> --review <link> --merge --programme` is a merge into `main` (a story's or a final PR) on your recorded, time-bound request: refused unless the braid is a row of a running programme whose preset at that moment, read from `origin/pm/<slug>`, has `merge: all`, with the same evidence as `--preset`; the acceptance records the programme, its preset and its until-time.
- After merging a strand, the coordinator starts the next item without waiting for the braid branch's CI. It reads that CI in one short `braid ci <number> --timeout 0.25` call (`braid wait` before 0162/B) when it checks the next strand's PR, and before opening the final PR; a red braid branch gets a fix strand first. The final PR's own CI is watched, so nothing reaches `main` on a red braid branch ([decision D91](decisions.md)).
- A project's `merge-gate:` in `BRAID.md` ([decision D102](decisions.md)) runs before every merge `braid accept --merge` makes, a strand's into its braid branch and any into `main` unless `merge-gate-on` narrows it. It runs under every preset and when you ask for the merge; no preset or flag skips it, and a failing gate (exit code other than 0, or no answer in 9 minutes) refuses the merge, changing nothing. Merges made elsewhere (GitHub's button) are the project's branch protection's to guard.
- With `reviewer-with-bots: L-only` in `BRAID.md` ([decision D104](decisions.md)), a tier S or M item the review bots reviewed gets no braid reviewer: the bots' review, with every thread resolved by the worker, is its independent review for a merge under a preset. The default, `always`, keeps the braid reviewer. The CLI doesn't check it: picking the review is the coordinator's step.
- Whether a stop case needs you stays the coordinator's judgement against the preset's table; the CLI checks only the `merge` value.
- A decision made under a preset is logged as an ordinary log entry whose text starts with `Decided:` (`braid log <id> "Decided: ..."`). Your answers and the PM's (with its reason) are on [the request record](braids-format.md#the-request-record), recorded with `braid answer <name>`. `braid decisions <id> [--since <date, time or sha>]` lists both, the `Decided:` entries and the answered requests, and the recap draft carries them under Decisions, so you read them in one place.
