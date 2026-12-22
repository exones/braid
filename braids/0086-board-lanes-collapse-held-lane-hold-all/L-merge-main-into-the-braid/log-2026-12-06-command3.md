## 2026-12-06 07:49Z

Decided: Both sides gave a different thing the field name `long` on the board data: 0086/J's long turns (`long` on a card and a programme) and main's size-valve mark (a string). Kept both: the valve mark is renamed `valve` (model.ts, programme.ts, valve.ts, App.tsx, test/board-valve.test.ts); no behaviour changes. Why: renaming the older, narrower name touches less than changing the long-turn type that the pushes and Needs You read.

## 2026-12-06 07:49Z

Found: main's notice gate answers a send `queued` (status 1), which 0086/E's delivery seam read as a failure and retried. `deliver` now returns `{ ok: true, queued: true }` for it without a retry and the resume step treats it as waiting, as main's resume did.
