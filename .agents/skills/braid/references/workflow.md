# How work moves

For people, and for an agent that needs to know how braid is built up. The skills don't ask you to read it.

- **A braid** is one job: `braids/<number>-<slug>/` with `brief.md`, one log file per thread and `report.md`. One agent owns it: plans, builds and delivers it. **A strand** is a part of a braid too big for one piece. **A programme** is a goal of several braids, with a PM and a plan on the branch `pm/<name>`.
- **Statuses:** `Backlog` (an idea or an outline), `Planned`, `Working`, `Done` (its pull request merged), `Dropped`. They are on the record branch `braid-records`, changed only by commands. Queued and Held are lanes of the board.

| | Branch | Pull request into | Merged by |
| --- | --- | --- | --- |
| A braid | `braid/<number>-<slug>` from `main` | `main` | the user, or its owner or PM where the [autonomy](https://github.com/exones/braid/blob/main/docs/autonomy.md) says so |
| A strand | `braid/<number>/<letter>-<slug>` from the braid's branch | the braid's branch | its owner, unless the autonomy keeps it for the user |
| A programme's first braid | as a braid | `main` | always the user |

- **Every branch has one writer.** Nobody rebases or force-pushes a shared branch, and merges are merge commits. Only braid's commands write `braid-records`, `braid-inbox` and a programme's plan.
- **Before a merge:** a fresh reviewer's answer on the code that is merged, the checks on GitHub green, every box ticked, a complete report. At most three reviews, later ones only of what changed; then whoever merges decides.
- **Leftovers** found on the way are notes in the inbox (`braid note`), not work.
- The older way, with a coordinator, a worker and strands by default, still works with the commands it used.
