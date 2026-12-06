## 2026-12-06 10:40Z

Decided: (coordinator) braid resume sends the go texts; absorbed into 0086/H. `braid resume <number>` and `--programme <slug>` from the CLI now call `sendGo` as the board's Go and `--all-holds` do (new `resumeHoldCommand`; the synchronous `resumeCommand` stays for in-process callers), so the skills keep no hand-sent go. The earlier hand-sent go deviation is withdrawn.
