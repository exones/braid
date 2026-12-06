## 2026-11-29 13:43Z

Decided: --by user stores who: user with by: coordinator (by: pm for a programme's hold), so by stays in today's PAUSERS and an older braid keeps the record (PM-approved shape, snowy-rabbit-r7zc). A plan's own hold:/state: held is read only while no record is tagged with that programme. On the board a hold wins over a limit record, and the steerer's timer and braid resume --limit leave such a limit record waiting (D90). Older-reader check: old valid() copied into test/holds.test.ts passes on the new records.

## 2026-11-29 15:47Z

Review round 1 (PR #415 comment 7257606434): braid pause --provider now refuses a plan-held braid through holdsAt; tests added for resume --limit (one, --all), the board resume action, pausedNow and pausedOrHeld against a plan hold; programmeHeld reads through withHolds; Decided: a Go for a programme (goProgramme, or goBraid releasing its last tagged hold) stamps programme:<slug> in .braid/resumed.json, and the plan fallback reads only a hold: newer than that, so a stale plan hold never returns and no new store is added. Also: unknown who is ignored, not the record; steerer test fakes get sig instead of a cast; braid resume <n> says when the plan still holds the braid.

## 2026-11-29 17:15Z

Review round 2 (comment 7259171549): programmeHeld with no open braid counts the plan's own hold while it reads (D100); braid resume <n> on an own hold names a plan that still holds it; a Go that lets go of nothing records no release; holdBraid replacing a programme's last tagged hold records the release; resumed.json comment says it holds programme:<slug> keys. The release stamp stays as is pending the PM's answer (data).

## 2026-11-29 17:16Z

The PM approved the release key (bumpy-pebble-n0rl, A: "Approve the release key"): programme:<slug> in .braid/resumed.json is an additive key in an existing local state file, old and new readers keep or ignore it, and it is cheap to change later.
