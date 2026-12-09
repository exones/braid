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
digest: 20:03 · 3 done · 3 running · 2 queued · 7 PM decisions
rows:
  - P1 | 0001 | Login | running
  - P2 | 0002 | Search | done
  - P3 | - | Packaging | planned
---
```

- `programme` (required): the slug, lower-case words joined by `-`; it must match the branch `pm/<slug>`.
- `title`, `goal` (required): one line each; `goal` is the user's goal in short.
- `thread`: the PM's T3 thread id (the PM thread button and the stall read it).
- `limit`: how many braids run at once, a whole number.
- `state` (required): `running`, or `stopped` when the user ends the programme (older plans: `held`, `done`).
- `hold`: empty, or `<ISO time> <the user's words>` for a held programme with no open braid.
- `next`: what starts next. `digest`: the PM's latest one-line summary.
- `rows`: one per plan row, `P<n> | <braid number or -> | <title> | <state>`, the state one of `planned`, `running`, `waiting on user`, `ready to merge`, `done`, `stopped`, `dropped`. The board reads it from the braid (a queued braid's row reads `queued` on the card; the file keeps `running`); only `dropped` and `stopped` are kept by hand. A braid number may appear in one row only. The rows tie a braid to its programme (its 🧭 tag, Only these); so does a fast-lane sprinter's launch record under the plan's `thread` (`braid launch --role sprinter --thread <pm>`), with no row (0134).
- Any other key, a missing required key or a bad value is an error naming its line. `-` or an empty value means none. `braid check --plan <file>` checks a plan file.
