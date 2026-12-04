---
id: '0108'
title: "Quiet resumes: staggered, no wakes for held braids"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: main
---

## Goal

When a provider's usage window reopens, the board wakes paused agents one at a time and sends each thread as few messages as it can, and a held braid hears nothing until it is resumed. For the user, whose coordinators may carry 500k to 800k tokens: every wake re-reads the whole context, and after an hour idle re-caches it at full price.

Fast lane: a fix coordinator runs this by hand (one worker, one reviewer, at most two fix rounds).

**Cause.** On 2026-12-03 the weekly Claude window reset at 07:00 local and the board resumed every limit-paused braid in the same minute. One coordinator its PM had held by a message (not by `braid pause --hold`, so the board didn't know) got three wakes in 73 seconds on a 750k context:
- 06:05:34Z "Resume: <n> was paused by the board for <provider>; go on where you left off" (the limit resume);
- 06:06:37Z "<request> acknowledged by the user (the asker … is not woken)";
- 06:06:47Z "<request> answered by the user: … (the asker … has it too)".

Expected size: about 300 to 450 lines in 6 to 9 files, most of it tests. If it turns out bigger than a day of work, stop and tell the coordinator before building.

## Start here

- `src/board/resume.ts`: `resumePauses`, the one resume path of a limit pause (timer, early resume, Resume now, `braid resume --limit`); a failed send stays pending (`resuming.failedSince`) and the acting board retries it each refresh.
- `src/board/steerer.ts` (around `resumePauses(`): the board's timer resume, one call per reason, every due record at once.
- `src/commands/pauses.ts`: `braid resume --limit [--all]`.
- `src/board/wake.ts`: request wakes (done-when endings, answers recorded elsewhere, follower wakes, `tell`, `retryWakes`, `wakePageAnswer`); already holds a held or paused braid's wake back (`REASONS.held`) and retries it after resume.
- `src/board/remind.ts`, `src/board/nudge.ts`: other board sends to threads; check which skip held braids.
- `src/commands/board.ts` (around lines 560, 589, 1533): where the wakers run.
- `src/braids/pauses.ts`, `docs/braids-format.md` "Pauses": the record (`reason: hold`, `resuming`, `resumed`).
- `docs/board.md` "Provider limits", "Wakes".

## Change

1. **Staggered resume.** When a window reopens, the board resumes paused agents one at a time, a gap apart: default 3 minutes, configurable through the optional `limits:` key of `BRAID.md` (for example `resumeGap`, in minutes) if that's the natural place. Across all records due, not per record: the first agent at once, the next one gap later, and so on. The order survives a board restart (derive it from the record, e.g. `resumed` and `resuming`, not from memory alone). A send that fails stays pending and is retried as today; it doesn't block the queue for longer than its own turn. `braid resume --limit` by hand (one braid) stays immediate; `--limit --all` follows the gap or says it leaves the rest to the board, whichever is simpler (write which in the report).
2. **No wakes for held braids.** A braid with a hold record (`braid pause --hold`) gets no resume text and no board notices of any kind (acknowledgements, answers recorded elsewhere, dismissals, done-when wakes, FYIs, reminders, nudges). Check each send path today and list in the report which already skipped holds. What was held back is delivered after `braid resume`, as one message per thread (through 3's coalescing), not one per notice. A send that fails stays pending and is retried, as today.
3. **Coalesce notices.** The rule (keep it this simple): per target thread, the board sends at most one notice message per window (default 2 minutes). A notice to a thread with no board message in the last window goes at once, so an answer the thread waits on isn't delayed. Notices that come while the window is open are queued and go together, as one message (each notice its own line, in order), when the window ends. The resume text of 1 counts as a notice, so a resume and the acknowledgement and answer a minute later make two wakes, not three. A queued notice is not recorded as delivered until its combined message went through; after a board restart, what was queued is derived again from the record (the existing "owed" and "answer not delivered" marks), so nothing is lost and nothing goes twice beyond today's one known gap.
4. **PM-held braids.** `.agents/skills/braid-pm/SKILL.md` "Hold" covers the user's hold only. Add one line: any hold of the PM's own, not only the user's, is recorded with `braid pause <number> --hold "<why>" --thread <PM thread> --by pm`, never only by a message, so the board knows.
- Docs: `docs/board.md` (Provider limits, Wakes), `docs/braids-format.md` if the record changes, `docs/cli.md` and the CLI help if `braid resume` behaves differently, and a row in `docs/decisions.md` numbered `D0108.1` in the Numbering paragraph's form, with its dated line in `docs/decisions-history.md`.
- Shared: the board's message delivery to T3 threads (`src/board/wake.ts` `tell`, `src/board/resume.ts`, the steerer's resume), used by every board wake, reminder, nudge and limit resume.

## Already decided

- Coalescing rule as in Change 3: first notice immediately, followers within the window batched to its end. Not a delay before the first.
- Defaults: resume gap 3 minutes, notice window 2 minutes.
- Existing "send fails, stays pending, retried at each refresh" behaviour is kept; its tests must still pass.
- Fast lane, tier S, one PR into `main`. The user merges.

## Out of scope

- `braid pr wait`, the fast lane's own commands (0104, fast fixes and bounded threads).
- Changing which threads get a resume text, or the PM-run braid's one-message-to-the-PM path, beyond the gap and coalescing.
- Any change to `.braid/` files by hand.

## Completion

- [x] Staggered resume: due agents are resumed one per gap, first at once, the gap configurable, order kept across a restart
  Proof: unit tests with a fake clock: three paused agents due at once get their texts at 0, 3 and 6 minutes and not before; a custom gap is honoured; a restart mid-queue doesn't resend or skip. They fail on today's code.
- [x] A held braid gets no resume text and no notices until `braid resume`, then exactly one combined message per thread
  Proof: unit test: an ack, an answer recorded elsewhere and an FYI on a held braid send nothing; after resume the thread gets one message holding all three. Fails on today's code (separate sends).
- [x] Notices to one thread within the window go as one message; one with no recent message goes at once
  Proof: unit tests with a fake clock: first notice sent at once; two more within 2 minutes sent together at the window's end; a notice after the window sent at once.
- [x] A send that fails stays pending and is retried, now also for a combined message
  Proof: the existing pending and retry tests pass unchanged; a new test fails the combined send once and sees it delivered, once, on the next refresh.
- [x] The braid-pm skill says every PM hold is recorded with `braid pause --hold`
  Proof: the diff of `.agents/skills/braid-pm/SKILL.md`: one line in "Hold".
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, and `docs/decisions.md` has D0108.1
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written (Impact, Verified, Assumed or not checked), and a surprises-only log
  Proof: report.md and the log in the PR.

Tests never touch port 7800, the real `~/.braid`, real T3 threads, the real `braid-requests` or `braid-inbox` branches, or drive F:.

## Plan

- `src/board/notices.ts`: a notice gate wrapping the T3 runner the notice senders use (wake, answers, reminders, nudges, limit resume, page answer/retry): a `thread send` is queued and answers `queued`; `flush` at the end of each refresh sends one combined message per thread whose 2-minute window is closed; the senders treat `queued` as "not yet" and ask again, then are answered "sent" for what the combined message carried.
- `src/board/steerer.ts`: timer, early and gone resumes take one record per `limits.resumeGap` (new `limits:` key, default 3); failed-send retries and by-hand resumes are not gated.
- Docs, D0108.1, the braid-pm Hold line, tests in `test/board-notices.test.ts` and `test/board-steer.test.ts`.
