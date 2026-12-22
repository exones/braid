# 0182: Old hold records no longer stop running braids

## What changed

- **Releases are marked** (`leaves: true` on a release event, `src/braids/holdrecord.ts`). A release without the mark, later than a programme's hold from before 0180 (tagged records, or a plan line naming no holder), lets the braid run despite that hold, so the board sends it no Hold. A release written since this change never does. A `hold:` line written by hand names no holder, also one written since 0180 (the skill does not support hand-written lines): it reads as old, so a release by an unmarked CLI lets the braid run.
- **Local records** in `.braid/pauses.json` tagged with a programme no longer make a programme hold: each holds only its braid, and none once outdated (plan running with no `hold:` line, and the braid worked or it or the programme was released later). `braid release <n>` and `--programme` clear them; a braid Hold all still holds gets no go text and the PM isn't told to go on with it. `braid release <n>` on an outdated record only clears it: no go text, no move in the line.
- **Programme release:** no go text for Done or Dropped braids; the coordinator of a never started braid is told to start nothing until the PM's or the user's Start; with every freed braid Done, the PM is still told.
- **Speed:** the lifecycle is read once per read of the holds, only when an old local record asks. `holdsOf` with 25 such records on Windows took 37.4 s at 82bd155a and 0.12 s after the change.
- Docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`.

Dropped by the user's decision (yellow-otter-y9h0): the safety net for holds from before 0180. Accepted: work under a programme hold from before 0180 is told to hold, as under any hold, unless the braid was released.

For later items:

- `braid release --programme <slug> --first <n>` with only old local records ignores `--first` (already in the inbox).

Needs the user: none

## Impact

- components: the board (go texts of a programme's release, its lanes), `braid release` and `braid resume` (local records, go texts).
- components: the other readers of the holds answer differently for old records too: `braid start`, `queue --take`, `accept` and the wakes.
- data: release events on `braid-requests` gain `leaves: true`, which older versions ignore; an older version that rewrites a hold file drops the mark.
- upgrade: old hold records are read as above; a programme hold from before 0180 tells its braids to hold unless they were released; holds made since 0180 behave as before.
- docs: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`.
- client communication: none needed beyond these docs; no skill changed.

## Verified

- Worker gate `npm run verify` on the head: exit 0; `tests 1592, pass 1592, fail 0, skipped 0` (about 25 minutes). It ran the test files its selection picks for the changed files against `origin/main`.
- Faults 1 and 2: the `0182:` tests of `test/programme-switch.test.ts` fail on base 96189ca1 and pass on the head (base run in a temporary worktree).
- Release under Hold all and of an outdated record: the two tests of `test/programme-switch.test.ts` for them fail at b13bf0ee (run in a temporary worktree) and pass on the head. The test of a braid with a hold of its own beside a free one passes at both.
- Release paths against covering holds (a temporary test, not committed, on temporary repositories): `release <n>`, the card's Go, the held card's Queue, `--only`, `--first`, `--programme`, the board's programme Go, Hold all's release (CLI and board), each against an own hold, a programme's hold, Hold all and a usage limit, with old local records as a base too where they apply. A braid another hold still held got no go text. Under a usage limit a text either wasn't sent or said the braid stays paused until its resume. `--only` lets the braid run despite the programme and Hold all, as asked; `--first` is refused for a braid with a hold of its own. The test's CLI runs list no coordinator in T3, so coordinator texts were seen on the board paths, which send through the same function.
- A braid released before 0180 gets no Hold: the `0182:` test of `test/board-hold-go.test.ts` fails on `origin/main` (b6ed2986), which sent Hold to the braid's coordinator, worker and reviewer, and passes on the head.
- The net is gone: `rg` for its names over `src`, `web/src`, `docs` and `test` finds nothing of it; `steerer.ts`, `pause.ts`, `pauses.ts` and `App.tsx` equal `main`.
- `holdsOf` timing: a script with 25 local records on a temporary repository: 37408 ms at 82bd155a, 116 ms after the lifecycle change. A test counts one lifecycle read.

## Assumed or not checked

- assumed: a release written by 0180 itself (2026-12-20 to this change) has no mark either, so it also counts where the programme's hold is older than 0180. Over a hold made since 0180 it does not, except a `hold:` line written by hand, which names no holder and so reads as older than 0180.
- inferred: "the braid's later work" is read from its lifecycle events only (start, accept, done, moves), not from commits or logs; where none says so the record holds its braid.
- Not checked: nothing was run against real `.braid/` state, a real T3 or the running board.
