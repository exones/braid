## 2026-11-29 22:50Z

Decided: reminder cadence 1 h, then 3 h after the first, then every 6 h; a new estimate restarts the gaps.
Decided: a declared long run only postpones the mark (flagged at the later of 60 min and the declared time); held, paused and Done braids and a thread waiting on a pending question get no mark.
Decided: the Board action opens the board's printed address without the token (Tailscale with --host, else 127.0.0.1, which only the PC opens).

## 2026-11-30 00:34Z

Decided: a thread's turn is T3's activeRunId; its start is the MCP run's startedAt, else the board's first sighting. The Long turn push is deduped in notified.json by thread and run, kept a week.
done: build, docs, tests, gate steps in foreground batches (npm run verify exceeds one foreground command).

## 2026-11-30 00:46Z

The user answered grumpy-cactus-095h with C, 'No Board button' (sent by the coordinator): no push has a Board action or any board address; Thread stays where there is a thread, a push without one gets no action. This replaces the Board action of purple-pencil-b8qo. Done: the board-link file, the sender's lookup and ?view=requests removed; the 'Open the board' text line on pushes without a thread is back (words only).

## 2026-11-30 01:37Z

The review at 59d1c4bc: fixed. Decided: on a goal card a long turn ranks below every other Needs You need and shows under the headline; a Done braid's unfinished strand gets no mark. The docs were wrong about PR watches: T3 shows them and a watching thread counts as running.

## 2026-11-30 02:23Z

The re-check at 46594942: fixed. Decided: a question left open on a Done strand stays the headline over a long turn, as one of Needs You would. The t3-thread link worry is not real (an outside client like the board gets https links); the leftover is dropped.
