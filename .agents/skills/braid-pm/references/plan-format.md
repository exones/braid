# Plan file front matter

The fields the board reads from a programme's plan file (`pm/<slug>.md`), in the brief's YAML subset (`key: value`, quoted or plain strings, lists). Example:

```markdown
---
programme: working-product
title: Working product
goal: A working product per the specs
thread: 11111111-aaaa-4bbb-8ccc-222222222222
limit: 3
state: running
hold:
next: P3 Packaging, after 0006 merges
digest: 20:03 · 3 done · 3 running · 1 queued · 0 held · 7 PM decisions
rows:
  - P1 | 0001 | Login | running
  - P2 | 0002 | Search | done
  - P3 | 0007 | Export | queued
  - P4 | - | Packaging | backlog
queue:
  - 0007 2026-12-15T10:00:00.000Z
autonomy: free until 2026-12-19T18:00:00+01:00 then steady
---
```

- `programme` (required): the slug, lower-case words joined by `-`; it must match the branch `pm/<slug>`.
- `title`, `goal` (required): one line each; `goal` is the user's goal in short.
- `thread`: the PM's T3 thread id (the PM thread button and the stall read it).
- `limit`: how many braids run at once, a whole number. The places of `braid pace on` come on top and are not in the plan.
- `state` (required): `running`, or `stopped` when the user ends the programme (older plans: `held`, `done`).
- `hold`: empty, or `<ISO time> <words>` while the programme is held, who holds it and what it waits for inside the words; it holds every open braid of the programme. Written only by `braid hold --programme` and cleared by `braid release --programme` (or the board's Hold and Release), never by hand.
- `next`: what starts next. `digest`: the PM's latest one-line summary.
- `rows`: one per plan row, `P<n> | <braid number or -> | <title> | <state>`, the state one of `backlog`, `planned`, `queued`, `running`, `held`, `done`, `dropped`. The board reads it from the braid's lane (Not started: `planned` or `backlog` by its section; Queued: `queued`; Working and Needs You: `running`; Held: `held`; Done: `done`, or `dropped`); a row with no braid reads `backlog` or `planned` as written; only `dropped` is kept by hand. Older words still read: `waiting on user` and `ready to merge` as `running`, `stopped` as `dropped`; `braid check --plan` notes them with the word to write. A braid number may appear in one row only. The rows tie a braid to its programme (its 🧭 tag, Only these); so does a fast-lane sprinter's launch record under the plan's `thread` (`braid launch --role sprinter --thread <pm>`), with no row (0134).
- `queue`: the programme's line, first in line first, each `<braid number>|P<row> [<ISO time it was queued>]` once: a Planned or started braid of the rows, or a row with no braid yet. Written only by the `braid` CLI and the board, each one commit that changes only these lines (on `origin/pm/<slug>` while the PM's worktree has the branch: the PM pulls before its next edit). Missing or empty: the line is empty. A braid CLI older than 0162 refuses this key; older than 0171, a row item.
- `autonomy`: the programme's autonomy, `<preset> [until <ISO time with offset> [then <preset>]]` on one line: what the PM decides itself versus brings to the user (a braid's own preset still binds its coordinator). Past the until-time the then-preset runs, else the project default; missing: the project default. Written only by `braid programme autonomy <slug> <preset> [--until <time>] [--then <preset>]` and the board, each one commit that changes this line and adds a `## Change log` line. `braid check --plan` checks the time and the preset names. A braid CLI older than 0173 refuses this key.
- Any other key, a missing required key or a bad value is an error naming its line. `-` or an empty value means none. `braid check --plan <file>` checks a plan file.
