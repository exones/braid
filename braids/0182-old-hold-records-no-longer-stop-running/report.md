# 0182: Old hold records no longer stop running braids

## What changed

- **Releases are marked** (`leaves: true` on a release event, `src/braids/holdrecord.ts`). A release without the mark, later than a programme's hold from before 0180 (tagged records, or a plan line naming no holder), lets the braid run despite that hold. A release written since this change never does. A `hold:` line written by hand names no holder, also one written since 0180 (the skill does not support hand-written lines): it reads as old, so a release by an unmarked CLI lets the braid run.
- **Local records** in `.braid/pauses.json` tagged with a programme no longer make a programme hold: each holds only its braid, and none once outdated (plan running with no `hold:` line, and the braid worked or it or the programme was released later). `braid release <n>` and `--programme` clear them.
- **Upgrade:** for a programme hold from before 0180 over a braid with a working thread never told of it, the board sends no Hold, stops nothing, and tells the programme's PM once, naming `braid release <n> --only`. Only that hold stays quiet: Hold all, or new words for the programme's hold, reaches the braid's threads. Where only old local records hold the braid, the PM is told its programme is not held and to use `braid release <n>`.
- **Programme release:** no go text for Done or Dropped braids; the coordinator of a never started braid is told to start nothing until the PM's or the user's Start; with every freed braid Done, the PM is still told.
- **Speed:** the lifecycle is read once per read of the holds, only when an old local record asks. `holdsOf` with 25 such records on Windows: 37.4 s before (82bd155a), 0.12 s after.
- Docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`.

For later items:

- A braid the board left untold shows its hold as not sent yet; the card could say "not told: hold from before the upgrade".
- Hold all joining a braid's hold sends a text that quotes the first hold's words (as before this change).
- `braid release --programme <slug> --first <n>` with only old local records ignores `--first` (the coordinator captures it).

Needs the user: none

## Impact

- components: the board (hold step, go texts of a programme's release, one new message to the PM), `braid release` and `braid resume` (local records, go texts).
- data: release events on `braid-requests` gain `leaves: true`, which older versions ignore; an older version that rewrites a hold file drops the mark. The board's delivery file may hold `untold`.
- upgrade: old hold records are read as above; holds made since 0180 behave as before.
- docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`.
- client communication: none needed beyond these docs; no skill changed.

## Verified

- Worker gate `npm run verify` on the head: exit 0; `tests 1592, pass 1592, fail 0, skipped 0` (about 17 minutes), with `holds.test.ts`, `hold-record.test.ts`, `programme-switch.test.ts` and the board's hold tests.
- New tests fail on the base commit 96189ca1 (faults 1 and 2, run in a temporary worktree in round one: the three `0182:` tests of `test/programme-switch.test.ts` and the `0182:` upgrade test of `test/board-hold-go.test.ts`).
- Review round one's tests fail at 82bd155a and pass on the head: `node --test test/board-hold-go.test.ts` and `test/programme-switch.test.ts` with the head's test files fail 3 tests each there (Hold all and new words not sent, the lone record's PM text, lifecycle reads, all-Done release, coordinator-only text).
- `holdsOf` timing: a script with 25 local records on a temporary repository, run against both builds: 37408 ms at 82bd155a, 116 ms on the head.

## Assumed or not checked

- assumed: a release written by 0180 itself (2026-12-20 to this fix) has no mark either, so it also counts where the programme's hold is older than 0180. Over a hold made since 0180 it does not.
- inferred: "the braid's later work" is read from its lifecycle events only (start, accept, done, moves), not from commits or logs; where none says so the record holds its braid.
- Not checked: nothing was run against real `.braid/` state, a real T3 or the running board.
