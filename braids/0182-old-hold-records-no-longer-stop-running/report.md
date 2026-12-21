# 0182: Old hold records no longer stop running braids

## What changed

- **Releases are marked** (`leaves: true` on a release event, `src/braids/holdrecord.ts`). A release without the mark, later than a programme's hold from before 0180 (tagged records, or a plan line naming no holder), lets the braid run despite that hold. A release written since this change never does.
- **Local records** in `.braid/pauses.json` tagged with a programme no longer make a programme hold: each holds only its braid, and none once outdated (plan running with no `hold:` line, and the braid worked or it or the programme was released later). `braid release <n>` and `--programme` clear them.
- **Upgrade:** for a programme hold from before 0180 over a braid with a working thread never told of it, the board sends no Hold, stops nothing, and tells the programme's PM once, naming `braid release <n> --only`.
- **Programme release:** no go text for Done or Dropped braids; a never started braid is told to start nothing until the PM's or the user's Start.
- Docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`.

Expectation changed: `test/programme-switch.test.ts`, "upgrade: a braid whose tagged record was released on its own…" now expects the event keys `at, hold, leaves`, because a release written now is marked; it still counts by its tagged hold.

For later items:

- The card of a braid the board did not tell reads as a finished hold ("told 0 of 0") although its agents work; it could say "not told: hold from before the upgrade".

Needs the user: none

## Impact

- components: the board (hold step, go texts of a programme's release, one new message to the PM), `braid release` and `braid resume` (local records, go texts).
- data: release events on `braid-requests` gain `leaves: true`, which older versions ignore; an older version that rewrites a hold file drops the mark. The board's delivery file may hold `replies.untold`.
- upgrade: old hold records are read as above; holds made since 0180 behave as before.
- docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`.
- client communication: none needed beyond these docs; no skill changed.

## Verified

- Worker gate `npm run verify` on the head: exit 0; `tests 1587, pass 1587, fail 0, skipped 0` (about 27 minutes). This includes `holds.test.ts`, `hold-record.test.ts`, `programme-switch.test.ts` and the board's hold tests.
- New tests fail on the base commit 96189ca1 and pass on the head (base run in a temporary worktree with the head's two test files): `node --test test/programme-switch.test.ts` on base fails the three `0182:` tests (and the changed expectation above); fault 1 and fault 2 on a `deepStrictEqual` of the held braids, the release test on `Done: nothing` (base sent "Go on where you left off"). `test/board-hold-go.test.ts` `0182:` on base fails: it sent Hold to the coordinator, worker and reviewer of the working braid.

## Assumed or not checked

- assumed: a release written by 0180 itself (2026-12-20 to this fix) has no mark either, so it also counts where the programme's hold is older than 0180. Over a hold made since 0180 it does not.
- inferred: "the braid's later work" is read from its lifecycle events only (start, accept, done, moves), not from commits or logs; where none says so the record holds its braid.
- Not checked: nothing was run against real `.braid/` state, a real T3 or the running board.
