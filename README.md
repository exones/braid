<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="design/logo/svg/braid-logo-primary-reversed.svg">
    <img src="design/logo/svg/braid-logo-primary-color.svg" alt="braid" width="220">
  </picture>
</p>

<p align="center"><strong>Orchestrates agents. Keeps the ledger. Braids the work.</strong></p>

<p align="center">
  <a href="https://github.com/exones/braid/actions/workflows/ci.yml"><img src="https://github.com/exones/braid/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-082A48" alt="MIT licence"></a>
</p>

Tell braid a goal, or a business need. It splits the goal into small work items, has a coding agent build each one on its own branch, has the work reviewed, and hands you pull requests that are ready to merge. Everything is written down as plain files in your repository, so nothing depends on one chat staying alive.

<p align="center">
  <img src="docs/images/board.png" alt="The braid attention board on sample data: the Questions panel left of the lanes, then Working with a mark on each card that waits for you or broke, Queued (numbered, next in line), Held, Not started (Planned above Backlog) and Done folded" width="900">
</p>
<p align="center"><em>The board on sample data: the lanes say how far the work is, the marks and the Questions panel what waits for you or broke.</em></p>

## Start with a programme

A programme is how you hand braid a business goal and get on with your day. You write a few plain lines, such as "I need customers to pay by invoice; check with me before anything about money or stored data". A programme manager (the PM, the `braid-pm` skill) takes it from there:

1. **It slices the goal into braids**, each one a step you can try, and keeps the plan in a file on its own branch.
2. **It settles with you only what is hard to reverse** (the platform, the form of the product, security, stored data, anything outside the repository), as a short question on the board and the full text in chat. Cheap choices it makes itself and logs.
3. **It runs a coordinator per braid**, two at a time unless you set another limit, answers their questions as your proxy and starts the next braid when its dependencies are done.
4. **It checks each result live** by building and running the PR before it reaches you. It merges into `main` itself only while the programme's autonomy, which you switch for a time from the programme's card or `braid programme autonomy`, has `merge: all`; otherwise it brings those merges to you.

Start one in a T3 thread: `$braid-pm I need customers to pay by invoice; ask me before anything about money or stored data`. The board shows each programme in a panel with its braids, what the PM is handling and whether it stalled ([programmes](docs/board.md#programmes)). For a single story or goal, skip the PM and start a thread with `braid: add dark mode`.

## What braid does

- **Plan a goal into reviewed pull requests:** a plan to approve, then one PR per part ([walk-through](#a-walk-through)).
- **Review before it reaches you:** an independent reviewer on every change, at a depth set by what the change can break, review bots if you choose ([review bots](docs/getting-started.md#braid-on-a-large-repo)).
- **Questions and requests on the board:** a short line on the board, the full question in chat, saying what the answer unblocks and whether to decide, do or merge, or that it is only an FYI, with likely answers you can pick by letter, each with a name you can say aloud, `yellow-bear-7f3k` (two words and the four characters of its code `q-7f3k`), that `braid ask`, `braid answer` and `braid requests` read and write on a record branch, not in a chat ([questions and answers](docs/getting-started.md#questions-and-answers), [requests](docs/board.md#requests)).
- **Changes know their impact:** every strand's report names the areas it affects beyond its own code (docs, install, upgrade, data, client communication, or your project's own areas), a shared change lists its other readers and writers, and the coordinator adds them up in the braid's Completion boxes and closing strands; the final review checks every one is handled ([what AGENTS.md holds](docs/agents-md.md)).
- **Autonomy presets:** a file per project or braid says what the coordinator merges and starts itself and, per stop case, what it decides and what it asks you; decisions it makes are logged ([autonomy](docs/autonomy.md)).
- **Wakes, reminders and nudges:** a coordinator that waits ends its turn; the running board wakes it when the condition holds or when the PM records an answer for it, reminds whoever it waits for after 1 h, 3 h more, then every 6 h (`braid eta` holds that off), and nudges an agent that has gone quiet before it shows as stalled. When something breaks (failed checks, a stall, a long turn), the coordinator hears it first, then the PM, then you, and the card says who was told ([wakes](docs/board.md#wakes), [reminders](docs/board.md#reminders), [alarms](docs/board.md#alarms-climb)).
- **Bounded long threads:** a coordinator or PM thread past `limits.thread-items`, or with a large idle context whose prompt cache is about to expire, is marked on the board and asked once, at a safe moment, for its hand-off; the board then starts it again in a fresh context ([long threads](docs/board.md#long-threads)).
- **A fast lane for small fixes:** a fix whose cause is known (named files, one PR, no decision of yours) skips the coordinator thread: the PM launches a sprinter subagent that runs the worker, a reviewer and the CI wait (`braid pr wait`), and tells the PM it is ready to merge; at most three at once ([the CLI](docs/cli.md#commands)).
- **Cleaning up after merges:** `braid clean --yes` removes the worktrees and branches of merged items, also with submodules once nothing in them is unpushed; without a number it sweeps every finished item, finished planning and PM worktrees and T3's unrecorded `t3-*` checkouts (after `braid t3 login`). It keeps a worktree with uncommitted or unpushed work, an unfinished rebase or merge, or a T3 thread in it other than the finished item's own stopped subagents or a reviewer that has reported (its folder goes also while the item still runs) ([what it keeps, and what can't be got back](docs/cli.md#what-it-never-removes)), names each worktree it keeps and why, and asks you once per project about what only you can settle ([the CLI](docs/cli.md#braid-clean)). It also lists the temporary folders of Claude's chats and deletes those of braid's finished helpers that nobody touched for 7 days, for good ([scratchpads](docs/cli.md#claudes-scratchpads)). The board can run this every hour for a project that turns it on with `clean-sweep: on` in `BRAID.md`; it is off by default ([clean sweep](docs/board.md#clean-sweep)).
- **Fast reads:** `braid list`, `view`, `check`, `inbox`, `requests` and the other read commands answer in under a second on a large project, not in tens of seconds; GitHub's and T3's answers may be up to 30 s old, and `--fresh` reads them now (merges and `braid accept` always read fresh) ([the CLI](docs/cli.md#commands)).
- **Item times:** `braid times` shows per item when it was launched, when its PR opened and when it merged, from braid's own records ([the CLI](docs/cli.md#commands)).
- **Pausing before provider limits:** `braid limits` reads each provider's usage; when a window is down to its threshold (the share left, one setting per machine) the board pauses that provider's agents at a clean point by code and resumes them after the reset, early when usage drops, or on Resume now; a PM-run braid resumes through its PM ([provider limits](docs/board.md#provider-limits), [pauses](docs/cli.md#pauses)).
- **Working at the pace of the usage:** `braid pace` shows how fast each provider's week is really spent, where it stands at the reset at that speed, and how many places (stories or strands worked on at once) fit, so the week ends close to 95% used. By default it only measures; with `braid pace on` a new story or strand starts only when a place is free, and waits in its programme's line until then; when more are at work than fit, the lowest go back to the line after their current step ([pace](docs/cli.md#pace)). The board shows the same in its limits panel, with the last changes and why, and asks T3 for a new reading when the last one is old ([the board](docs/board.md#the-pace)).
- **Seeing heavy sessions:** `braid usage` lists the threads that used the most in the last day, with their context size and cache state. By default it reads T3's local database, so Codex and Cursor agents show too (a temporary solution until T3 exposes usage; `--source claude` reads Claude Code's transcripts instead) ([CLI](docs/cli.md)).
- **Tracing what the work costs (opt-in):** `braid trace on` keeps a local SQLite database of every Claude Code and Codex model call (tokens by kind, cache writes by lifetime, context, gaps) and of T3's per-turn totals for the rest, Cursor included, and of the threads braid launches, tied to their braid, strand and role, of every command and board action that changes state (not a read, a refused command or a no-op), of the messages between agent threads (labels and lengths, never text) and of the providers' limit windows; the board keeps it filled. `braid stats` shows the effective usage by role, braid, strand, thread, model or day (`--window`: as points of the weekly allowance) and, with `--metric`/`--metrics`, the coordination ratio (PM and coordinators per unit of all other work), cache hit rate, cold re-reads, cost per merged strand, the messages between the PM and the coordinators per merged strand, review and flow figures and the burn rate ([reading the figures](docs/cli.md#reading-the-figures)), and the board's Metrics page shows it as an Overview (tiles, usage by role and usage per day by role, with your own markers from `braid trace mark`), a By braid table, a call-by-call Thread trace and a Control view; `braid stats baseline save` names a period and `braid stats compare` judges a later one against it, with the daily ranges and a verdict of better, worse or can't decide. Numbers, ids, titles and roles only ([tracing](docs/cli.md#tracing)).
- **Gates that share the machine:** `braid gate` runs your gate command with at most two at once on a machine, so the board stays responsive ([the CLI reference](docs/cli.md#commands)).
- **The merge gate and `ci: all`:** your own gate runs before every merge braid makes, and `ci: all` waits for every check a PR gets ([braid on a large repo](docs/getting-started.md#braid-on-a-large-repo)).
- **Live checks by the PM:** it builds and runs a PR's head before the merge; after the merge the check is CI on the merge commit, and a live checker runs again only if `main` moved ([the PM skill](.agents/skills/braid-pm/SKILL.md)). A failure after the merge becomes a fix braid.
- **The attention board:** five lanes by how far the work is (Working, Queued, Held, Not started with Planned above Backlog, and Done; a card stays in its lane and marks what waits for you, or in red what broke; collapsible; Queued is each programme's numbered line of new and started braids waiting for their turn, under one heading per line (per project and programme with no filter), which you fill and reorder by dragging cards, or with Back to the queue on a started one; a Held lane for braids held on their own or paused for a limit, a Long turn mark on threads that run past an hour, and T3 approvals shown as requests), Open thread, merge on request, Hold (with a reason) and Go on a braid's or a programme's card (a programme's is one switch over all its braids, its card saying who held it and why, with Start where Hold was, and continuing one braid of it asks how) that tell its threads by code and count their `Held:` replies ([Hold and Go](docs/board.md#hold-and-go)), Hold all and Go all from the header or `braid pause --all` ([Hold all](docs/board.md#hold-all)), a programmes panel, a Questions panel left of the lanes, as wide as you drag it, that lists every open question one line each (the ones whose braid is held, queued or not started folded as Not active and out of the count; a question or a whole programme you snooze until a day folded as Snoozed, out of the counts and pushes, its asker told once, back by itself at its time or with Bring back, also `braid snooze`), grouped by project and programme or braid (or by kind, urgency or not at all), with filters and a search, and takes your answer (or Dismiss, or Acknowledge) in one click (on a phone a tap only picks, and Send sends it), that also holds what waits for you without a question (T3 waits, and under "Something broke" the alarms no agent acted on, a forgotten merge among them, with "Leave it"), and programme cards that show their requests as one count chip that opens the panel filtered to the programme, and a phone layout with a Board | Requests switch that `braid board --host tailscale` serves to your own login ([lanes](docs/board.md#lanes), [the Questions panel](docs/board.md#the-questions-panel), [Open thread and Merge on request](docs/board.md#open-thread-and-merge-on-request), [Tailscale](docs/board.md#on-tailscale)); on Windows `braid board service install` runs it at logon ([run at login](docs/board.md#run-the-board-at-login)); `braid t3 login` or its T3 button signs it in to T3's MCP, the token only in the OS secret store, so that a hold or a limit pause stops running agents and their subagents and the board hears T3's events ([T3 sign-in](docs/board.md#t3-sign-in)). A click is answered at once: the board saves it on your computer and does the git work, the push and the telling of the agent behind it (Start and Merge read under way until they have happened), and what fails comes back with the reason: an answer or a snooze with a button to send it again, a refused move, Start or Merge with OK ([outgoing clicks](docs/board.md#outgoing-clicks)). A Working braid that no thread, open PR, log entry or commit has moved for a day is marked stale.
- **The ideas inbox:** `$braid-idea` and `braid note` park an idea or a leftover where the board shows it ([the inbox](docs/board.md#the-inbox)).
- **Resume from the files:** briefs, logs and reports live in `braids/`, so any agent continues after a crash ([the braids/ format](docs/braids-format.md)).
- **Claude, Codex, Cursor, Antigravity and Gemini CLI:** agent skills plus a CLI that does the bookkeeping; agents run as threads in [T3 Code](https://github.com/pingdotgg/t3code) ([getting started](docs/getting-started.md)).

## Why braid

| The problem | What braid does |
| --- | --- |
| Agents lose context between sessions. | Plan, decisions and progress are files in Git (brief, per-thread logs, report), so a fresh agent reads them instead of guessing. |
| Agent code goes in unreviewed. | One writer per branch, an independent reviewer on every change, and a merge that is yours. |
| You can't tell what needs you. | The board marks each card that waits for you, with the reason, lists the same things in the Questions panel, and shows what will move without you (the numbered line, the waits badge, a hold with who and why); red only where something went wrong. |
| The work is stuck in one chat. | Items, not conversations, are the unit: any thread can pick one up from its folder in `braids/`. |

The reasons behind these choices are in [decisions](docs/decisions.md).

## A walk-through

You ask for dark mode. Here is what happens next.

1. **You state the goal** in a coordinator thread. braid plans it as one braid with three strands that run in order, and asks about anything risky (here, a change to what is stored per user) before it starts. You say go.

   <img src="docs/images/coordinator-thread.png" alt="Illustrative mock-up of a coordinator thread: a plan with strands A, B and C, then a recap of strand A" width="620">

   *Illustrative mock-up, not a real thread: the plan, and later the recap.*

2. **A worker builds strand A** on its own branch, runs the project's gate and opens a PR; CI runs on it.
3. **A reviewer checks the PR** against the brief, starting with CI rather than after it; findings and CI failures go back to the worker.
4. **You get a recap** and merge or ask for changes. Until then the board shows the item where you can act on it:

   <img src="docs/images/item-panel.png" alt="An item's details as a side panel over the board: a strand with its question for you, its fields and its brief" width="760">

   *An item's details open as a side panel over the board (sample data), here a strand with a question waiting for you.*

5. **Strands B and C follow.** With a preset such as `steady`, the coordinator merges the strand PRs into the goal's branch itself and starts the next one; with `careful` each waits for you. The final PR into `main` is yours either way.

   <img src="docs/images/flow.png" alt="Illustrative diagram: you state a goal, the coordinator plans strands, workers build, reviewers check, you merge; the ledger in Git underneath" width="900">

   *Illustration of the flow, not a screen.*

Away from your desk, the same board fits a phone, and the inbox keeps ideas and leftovers from getting lost:

<p align="center">
  <img src="docs/images/board-phone.png" alt="The board on a phone: tabs for Working, Queued, Held, Not started and Done, and Working cards with their marks, a question that waits for you and checks that failed" width="260">
  &nbsp;&nbsp;
  <img src="docs/images/inbox.png" alt="The inbox page on a phone: leftovers, each with its source and age" width="260">
</p>
<p align="center"><em>The phone layout (one lane at a time) and the inbox of leftovers, on sample data.</em></p>

## The parts

- **A programme manager** takes a business goal, slices it into braids and runs their coordinators for you.
- **A coordinator** is the agent you talk to. It plans with you, launches the other agents and reports back.
- **Workers** each do one item on their own branch, run the gate and open a PR. In T3 a worker is a subagent the coordinator launches with `braid launch`, and the coordinator, not the worker, waits for the PR's CI.
- **Reviewers** check every PR independently before it reaches you, at a depth set by what it can break.
- **Braids and strands:** a braid is a story or a goal; a goal is split into strands, its parts, which run in order.
- **The ledger** is the `braids/` folder: one folder per braid and strand with its brief, logs and report, plain Markdown in Git, managed with the `braid` CLI.

## Quick start

braid runs on Node.js 24 and 26. Use a current release of either; the lowest that work are 24.22.0 and 26.13.0. braid is developed on 26. You also need Git, the GitHub CLI (`gh`, signed in with `gh auth login`), [T3 Code](https://github.com/pingdotgg/t3code) running with an agent provider in it and its `t3` command on `PATH`, and a GitHub repository to work on. The current CLI isn't on npm yet (the `@exones/braid@0.1.0` there is an older CLI, see [npm distribution](docs/npm-distribution.md)), so build the package from a checkout once per machine:

```sh
git clone https://github.com/exones/braid.git
cd braid
npm ci --ignore-scripts
npm run build
npm pack --ignore-scripts
npm install -g ./exones-braid-0.2.0.tgz   # the file name npm pack printed
braid skills install                      # the skills for Claude, Codex, Cursor, Antigravity and Gemini CLI
braid t3 login                            # sign braid in to T3 Code
```

Then, in the repository you want braid to work on (`git init -b main` first in a new folder):

```sh
braid init      # writes BRAID.md and braids/, asking which provider does the work when there are several
braid doctor    # names what is still missing on the computer and in the repository, and what to do
```

Fill in what `braid init` lists, commit and push to GitHub, open the folder as a T3 project, run `braid board`, then start a thread in that project and write your first braid: "braid: add dark mode to the settings page".

The details, including updating, Backlog.md import and choosing a preset, are in [getting started](docs/getting-started.md).

## The CLI

```powershell
braid list               # braids and their strands, with status and run order
braid view 0002          # one braid: fields, report, logs, strands and its brief
braid new 'Search page'  # a new braid; its number is reserved on origin when it can be reached
braid status 0008        # each strand: lane, branch, PR, CI checks, agent thread
braid board              # the board in your browser
```

The full list is in [the CLI reference](docs/cli.md).

## Documentation

| Page | What's in it |
| --- | --- |
| [Getting started](docs/getting-started.md) | Installing the skills and CLI, `BRAID.md` (including which docs braid keeps true), setting up a repository, choosing an autonomy preset. |
| [What AGENTS.md holds](docs/agents-md.md) | A checklist of what a project's `AGENTS.md` holds for braid, including its impact areas. |
| [CLI reference](docs/cli.md) | Every command, with examples and exit codes. |
| [The attention board](docs/board.md) | What `braid board` shows, how it decides, and its actions (Start, Merge, Answer, Open thread, Hold, moving cards, a programme's autonomy). |
| [The braids/ format](docs/braids-format.md) | The files in `braids/`, branches and each command's behaviour. |
| [Autonomy presets](docs/autonomy.md) | The preset file a braid runs on, the three shipped presets and `braid autonomy`. |
| [Workflow](.agents/skills/braid/references/workflow.md) | Items, tiers, branches, merges and checks. |
| [Skills](.agents/skills/braid/SKILL.md) | How agents plan ([braid](.agents/skills/braid/SKILL.md)), run a goal as several braids for you ([pm](.agents/skills/braid-pm/SKILL.md)), do ([worker](.agents/skills/braid-worker/SKILL.md)) and review ([reviewer](.agents/skills/braid-reviewer/SKILL.md)) items, research one question with checked evidence ([researcher](.agents/skills/braid-researcher/SKILL.md)), measure and compare runs you can trust ([experimenter](.agents/skills/braid-experimenter/SKILL.md)), and note your ideas for later ([idea](.agents/skills/braid-idea/SKILL.md)). |
| [Decisions](docs/decisions.md) | Current requirements and their reasons. |
| [Decision history](docs/decisions-history.md) | Superseded decisions, former wording and the dated log. |
| [Roadmap](docs/roadmap.md) | What comes next. |
| [npm distribution](docs/npm-distribution.md) | The release path and the steps before publication. |
| [Development](docs/development.md) | Building, testing, the gates and CI. |
| [Brand](design/README.md) | The logo, colours and their use. |

This repository is planned and built with braid: its own items are in [`braids/`](braids/), past epics in [`epics/`](epics/README.md). [`inspiration/`](inspiration/README.md) is reference material only; its permissions, hosts and credentials don't apply here.

## Contributing

Issues and pull requests are welcome. Building, testing and the checks before a PR are in [development](docs/development.md); agents also read [AGENTS.md](AGENTS.md).

## Licence

[MIT](LICENSE)
