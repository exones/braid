# 0108 Quiet resumes: staggered, no wakes for held braids: report

## What changed

- **Staggered resume** (`src/board/steerer.ts`): the board's timer, early and gone resumes take one record per `limits.resumeGap` (new optional `BRAID.md` key, default 3 minutes) across everything due, in resume-time order. A failed send is retried at each refresh as before (not gated); Resume now and `braid resume --limit` are immediate. **`braid resume --limit --all` stays immediate** (the CLI is one-shot and not gated); logged as `Decided:`.
- **Notice gate** (`src/board/notices.ts`, new): every board notice to a thread (wakes, answers, dismissals, follower notes, reminders, nudges, the limit resume, the page's answer and Retry) goes through one gate: at most one message per thread per 2 minutes, the first at once (at the end of the refresh that found it, with the others found in it), followers together, one line each. A queued notice records nothing; its sender asks again at the next refresh, so a restart loses nothing and a failed combined send is retried.
- **Held braids**: no new code was needed to stop sends; the gate makes what is owed after `braid resume` go as one message per thread.
- **PM holds** (`.agents/skills/braid-pm/SKILL.md` "Hold"): one line, as the user asked through the PM.
- Docs: `docs/board.md` (Provider limits, Wakes), `docs/cli.md`, `docs/getting-started.md`, `docs/braids-format.md` (the `resumeGap` key), `docs/decisions.md` D0108.1 and its line in `docs/decisions-history.md`. `README.md`, `docs/autonomy.md`, `docs/roadmap.md`, `docs/development.md`, `docs/npm-distribution.md` checked: unchanged. CLI help: `braid resume` behaviour is unchanged, so unchanged.

## Send paths that already skipped a held braid (before this change)

- Condition wakes (`waker`, `live(r)` via the pause map, holds included) and programme requests of a held programme.
- Answer, dismissal and acknowledgement wakes (`tell`: `blocked` held, recorded "answer not delivered: held", retried after resume), and the follower notes.
- Reminders and escalations (`remind.ts`: asker and addressee braid).
- Nudges (stall conditions include "no hold").
- Limit resume (`resumePauses` only takes `reason: limit`; a hold is never touched).
- Gap: a hold the PM keeps only by message has no record, so none of these skip it: that is Change 4 (the skill line).

## Impact

- `src/board/resume.ts` `resumePauses`: callers are the steerer, `braid resume --limit` and tests; a send answered `queued` leaves the record untouched and is listed in the new `queued` outcome. With a runner that never answers `queued` (the CLI, all existing tests) behaviour is unchanged.
- `T3Result` gained optional `queued`; wake, remind, nudge and resume senders treat it as "not yet" (no warning, no failure mark). Other senders ignore it and would treat it as a failure, but only the gated runner answers it, and it is given only to those four paths and the page's answer and Retry.
- `Limits` gained `resumeGap` (default 3): `readLimits` output and `DEFAULT_LIMITS` change; one test's expected object was updated.
- Page answer and Retry in a running board now answer "queued: goes with the thread's other notices" when the thread had a board message in the last 2 minutes (the wake follows within a refresh or two).
- Timer resumes in a project with many due records now take (n-1) gaps longer in total; by design.

## Verified

- Gate: `npm run verify` passes: 1026 tests, 1025 pass, 0 fail, 1 skipped (~7 min); output kept in the scratchpad.
- Stagger: `test/board-steer.test.ts` "three agents due at once are resumed at 0, 3 and 6 minutes…", "limits.resumeGap … sets the gap", "a restart mid-queue …", "a send that fails has had its turn …", "Resume now is not held back"; the existing "retried at each refresh, past the old give-up of 5" passes unchanged (it failed on my first version, see the log).
- Gate and hold: `test/board-notices.test.ts`: first notice at once, followers together at the window's end, one after the window at once, a failed combined send retried and delivered once, and three answers on a held braid send nothing, then one message per thread (asker and PM) after resume, recorded only after it went.

## Assumed or not checked

- inferred: a sender builds the same text at its next refresh, so the gate recognises it as delivered; if a text changed in between (a reminder with a moving clock) it goes once more.
- assumed: a restart mid-queue gives up one gap (the next record goes at the first refresh); the queue order itself is derived from the records. Tested, not a measured real restart.
- not checked: a real board against real T3 (tests use fake runners and clocks only); the page's answer path through the gate is covered by the wake test, not by an HTTP test.
- not checked: `--limit --all` timing (immediate, by decision).

For later items: none.
Needs the user: none.
