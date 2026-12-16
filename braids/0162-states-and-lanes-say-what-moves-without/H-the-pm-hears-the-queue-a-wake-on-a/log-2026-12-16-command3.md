## 2026-12-16 00:07Z

Decided: The PM's own queue change is told by a "(by the PM)" suffix on the commit subject (added when T3CODE_THREAD_ID is the plan's thread), read by the board from the tip, instead of a new state file. Removals (take, start, unqueue) never wake, so the PM's take needs no marker. The board keeps the last line seen in memory; its first sight of a programme is a baseline, so a board start wakes nobody. Alternative of persisting per-tip memory in .braid was dropped: a restart missing one change is cheaper than another state file.

## 2026-12-16 00:07Z

Decided: braid answer looks the wait up before the --from/--reason checks. A wait for the PM's go refuses every combination with the lift command (braid wait <n> --lift --by pm, checked in this CLI: queue.ts pmWaitCommand); any other wait refuses --from and --reason in one message. Provider limit in --take is read through braid limits --role coordinator (unreadable counts as not limited; the PM's own limits check stays).
