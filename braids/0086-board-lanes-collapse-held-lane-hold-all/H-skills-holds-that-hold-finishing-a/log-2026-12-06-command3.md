## 2026-12-06 10:29Z

Decided: A go given in chat keeps one hand-sent `Go from the user: …` text (coordinator to its stopped children, PM to held coordinators), because `braid resume <number>` and `braid resume --programme` clear the record and tell no thread (src/commands/pauses.ts resumeCommand; docs/board.md "After a hold"), and only the board's Go and `braid resume --all-holds` send go texts; instead of dropping every hand-sent go as the brief says, which would leave stopped threads waiting. The hand-sent hold is gone.
