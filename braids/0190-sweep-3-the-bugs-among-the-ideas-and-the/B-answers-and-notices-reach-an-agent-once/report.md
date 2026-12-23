An agent now gets each answer once, also when the board restarts right after sending it; an answer that comes late says when it was given; the board stops writing to a thread T3 says doesn't exist; and a limit push before the first refresh no longer makes the phone get every Done braid.

| Entry | Result |
| --- | --- |
| 2026-12-07-3x6f | Fixed (commit b99eebb67). The notice gate sent the message at the end of a refresh, but the mark was written only at the next one, so a restart in between sent it again. The gate now calls the sender back right after its send, and the wake writes the mark there; a wait's `met` too. A click on Retry, or an answer from the page, no longer doubles a wake of the same board: one still waiting in the gate goes with the click, one being sent is waited for, and one that went is not sent again while its mark is being written. |
| 2026-12-22-qszu | Fixed (same commit: both change the same lines of src/board/wake.ts). A wake that a hold or pause held back, or that goes more than an hour after the answer, says "It was given 2026-12-05 13:23Z, held back until now by a hold or pause: if you already acted on it, end the turn; else …". It is still delivered. |
| 2026-12-21-ojzo(2) | Fixed (same commit: the same gate code). After three sends that T3 answers with "thread was not found", the gate sends that thread nothing more until the board restarts and logs one line naming the thread and what it wasn't told. |
| 2026-12-06-xqn5(6) | Fixed (commit 1754ed0dd). A limit push on a file the notifier hasn't written yet leaves the key `first-run-due` in it, so the next refresh is still the first run and records old Done braids without a push. How `writeSent` writes is unchanged. |

**The gap that is left.** A board killed between the send and the end of the mark's write sends that wake again after a restart, and so does one whose mark couldn't be written before it stopped. Each write is a fetch, a commit and a push, and the marks of one combined message are written one after another: the Nth wake of a message stays open to this for N writes, not one. A second board that queued a wake before the first one's mark can also still send it, as before. Sending twice wins over losing the answer; a test pins it.

Decisions:
- An answer's date is also given without a hold once it is over an hour old (a board that was off, a thread that was archived): the same stale news, the same fix.
- Only a line that starts "The thread was not found" or "Thread <id> was not found" counts as a missing thread, T3's two sentences for it (read in the installed T3's code). One about the calling, a source or a parent thread, or "in project …", is retried.
- A gone thread's answer stays `answer not delivered: send failed` with Retry, as before; no new reason or record kind.

For later items:
- Reminders, nudges, the snooze and queue messages and the approval notice to the PM (src/board/remind.ts, nudge.ts, snoozetell.ts, queuewake.ts, autonomywake.ts, t3-requests.ts, valve.ts) still record at the refresh after the gate's send, so a restart in between can repeat one. Each can pass the gate the same `sent` callback. The entry was about answers, so they were left.
- The gap above would shrink if the marks of one message were written in one commit (the write jobs in src/braids/requests.ts take one request each), and further if they were committed locally first and pushed after (src/braids/gitbranch.ts has no way to push a pending commit without a new one).

Needs the user: none

## Impact

- components: the board. `noticeGate` (`rg noticeGate src test`: src/commands/board.ts, and board-notices, board-nudge, board-remind, board-steer, board-valve tests) keeps its behaviour for senders that give no callback, except that a missing thread is given up. `answerWakeMessage` and `followerMessage` take an optional age; nothing else in src/ parses the "Wake:" text.
- data: `.braid/notified.json` may hold the key `first-run-due` until the notifier's first write; its only readers are in src/notify/notifier.ts (`rg "readSent|notified.json" src`). Files written before load as before. The request record is unchanged.
- docs: docs/board.md, Wakes and Notifications.
- client communication: agents see the new sentence in late wakes; it says itself what to do.

## Verified

- Each fix has a test that fails on the old code: test/board-wake-once.test.ts and test/notify.test.ts run with the four src/ files of 1f3e5185, then with this branch. Red: "a board that stops right after the gate's send …", "an answer held back for weeks …", "a dismissal and the follower's line …", "a thread T3 says was not found …", "a click (Retry) …", and both "a limit push … before the first refresh …". Green on this branch.
- These two pass on both, and pin what must not change: "a mark that can't be written loses nothing …" and "any other failure is retried …".
- Docs checked: docs/board.md updated. Unchanged: README.md, docs/cli.md, docs/braids-format.md (its marks are the same), docs/decisions.md (nothing here was a user decision), docs/getting-started.md, docs/autonomy.md, docs/development.md, docs/roadmap.md, docs/npm-distribution.md, the CLI help.
- The worker gate: `npm run verify -- -Tests <25 files>` exit 0: docs checks, typecheck and build passed; tests 364, pass 364, fail 0, skipped 0 (44 minutes on a machine at full load).
- The set: `npm run verify -- -List` suggested 88 files, since src/braids/requests.ts and src/commands/board.ts reach nearly all. Kept: the tests of the wake, the notice gate, the notifier and their senders, the answer paths, holds and sprinters. Dropped: those reached only through src/commands/board.ts (tree, tailnet, start, promote, merge, github, metrics) or through requests.ts, which gained one read-only function. CI runs them all.
- Review round 1: three tests are red on b408616f's src/board/notices.ts and green now: "Retry on the second answer of a message whose first mark is still being written …", "a click for a thread the running flush hasn't come to yet …" (also when the click's send fails: the notice is still owed) and "any other failure is retried …" with a source and a parent thread. "a click during a send that fails …" passes on both and pins that nothing stays marked as under way.
- The worker gate of round 1: `npm run verify -- -Tests <10 files>` exit 0: docs checks, typecheck and build passed; tests 173, pass 173, fail 0 (11 minutes). The files: git-pin, board-wake-once, board-notices, board-wake, board-wake-delivery, board-answer, board-steer, board-nudge, board-remind, board-valve: what src/board/notices.ts changes or serves. The rest of the first set (the notifier, holds, requests and board snapshot tests) is left to CI, as the round touches none of that code and the machine is at full load.
- Added after the first CI run: test/git-pin.test.ts, which reads every test file and refused the new one for not importing the git pin first. `node --test test/git-pin.test.ts test/board-wake-once.test.ts` passes with the import and git-pin fails without it.

## Assumed or not checked

- inferred: T3's wording for a missing thread comes from the board log quoted in ojzo and from reading the installed T3's code; no send was made to a real T3. If T3 changes the wording, the board goes back to retrying.
- inferred: 3x6f's cause is the restart between send and mark (0160's log shows a board restart at that time); the double send was reproduced with a fake T3, not on the real board.
