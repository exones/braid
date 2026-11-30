# 0086/J report: Long turns, quieter nudges and pushes

What changed: the board's alarms now say when a turn runs long, stay quiet while a braid waits on its own PR, remind less often, and its pushes open in ntfy with buttons.

- **Long turn.** A thread whose turn has run 60 minutes puts its card in Needs You: `⏱ Long turn: the 0011 coordinator, 1 h 12 min on one turn`, with Open thread. A need already in Needs You keeps its line with the long turn under it; a handover gives way, and Merge stays. One push per thread and turn. Threads: coordinators, workers, reviewers, researchers, and a programme's PM (on its card). Held, paused and Done braids and a thread waiting on a question or approval get none. The lane table is in the brief's `## Plan`; `test/long-turn.test.ts` walks all 22 rows.
- **Where the turn's start comes from.** A turn is the run T3 names as `activeRunId`. The signed-in MCP read also gives the run's `startedAt`. Signed out (`t3 thread show` has no start time), the turn counts from the first refresh that saw that run (`<thread> turn` in `.braid/broke.json`), so it can be counted short, never long.
- **Declared long runs.** `braid long <id|pm/slug> <duration|time> ["<what>"] --thread <id>` records the turn under way in `.braid/long-runs.json`. The mark waits until that time, never comes earlier than 60 minutes, and a new turn ignores the record.
- **Waiting on a PR.** While an item PR or planning PR of the braid has checks running, or a coordinator's handover is open, none of the braid's stall clocks runs: no nudge, not Stalled. What the board can't see: T3's thread list and `thread show` name linked PRs but no watch, so a thread watching any other PR can still be nudged. Pause alarms and broken waits are unchanged.
- **Reminders.** 1 h after the request opened, 3 h after that, then every 6 h. An estimate holds them off; a new estimate restarts the gaps. The message now starts `Gentle reminder:`.
- **Pushes.** No `click`. ntfy view actions Board and Thread; Board only without a thread; the "Open the board" line is gone.
- **How Board opens.** It is the address `braid board` printed, without its token, plus `?view=requests`: the Tailscale address with `--host` (opens on the phone), else `http://127.0.0.1:<port>/`, which opens on the PC only. A running board leaves it in `~/.braid/board-<port>.link`. A push sent when no board has left one (`braid notify` with no board running) has no Board button.

Why: the user's asks of 2026-11-28 and 2026-11-29 (a hung command looked like work; waiting coordinators were nudged; hourly reminders; pushes opened T3 at once).

Validation:
- New `test/long-turn.test.ts` (10 tests): the lane table, the mark at 60 minutes and its end, the declared run, the start without T3's time, the PM, one push per turn, no nudge while checks run or a handover is open and a nudge after, the reminder gaps, the actions with no click and no token, `braid long`. Older expectations updated for the buttons, the cadence, the new `long` field and the demo's long turn.
- Gate: `npm run verify` takes longer than one foreground command may (10 min), so I ran its steps in the foreground: docs gate, typecheck, build, and all 95 test files in batches (`node --test`). All pass (1 skipped); batches that failed on old expectations were rerun green after the fix. `npm run verify` itself was not run as one command. Twice a batch overran 10 minutes and the harness moved it to the background; I stopped or discarded it and reran it in the foreground.
- F: drive: nothing was run against it.
- Screens, from the demo board:

![A coordinator's long turn on its card](C:/Users/exon/.braid/artifacts/braid/0086/J/1-long-turn-card.png)
![Needs You with the long turn among the other cards](C:/Users/exon/.braid/artifacts/braid/0086/J/desktop.png)
![Phone, what the Board button opens (?view=requests)](C:/Users/exon/.braid/artifacts/braid/0086/J/phone-requests.png)

Not checked live: no real push was sent to a phone, and no real hung thread was observed.

Differences from the mockups (frame 10): no "usual: up to" figure and no start-time line (the limit is one fixed 60 minutes); a PM's long turn on its programme card was not drawn.

Docs updated: `docs/board.md` (Long turn, Waiting on its own PR, reminders, notifications), `docs/cli.md` (`braid long`, `braid notify send`), CLI help, `docs/braids-format.md`, `docs/getting-started.md`, `README.md`, `docs/decisions.md` (D0086.3 to D0086.5; D70, D92, D93, D100 changed).

Size: about 660 changed lines in `src` and `web` (23 files) and 400 in tests, against the brief's estimate of about 450 in 12 files.

Open: nothing.

For later items:
- 0086/H: the worker, coordinator and PM skills should declare a long job (a full gate here) with `braid long <id> <duration> "<what>" --thread <their id>`; without it a normal gate run over an hour is marked.
- 0086/I: README and `docs/images` screenshots don't show the Long turn mark.
- Leftover: a Long turn push isn't cleared from the phone when its turn ends.
- Leftover: signed out, a turn that began before the board started counts only from the board's first refresh.

Needs the user: none
