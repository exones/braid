---
id: '0194/D'
title: "The board starts every fresh session"
status: Planned
labels: ["kind:story", "tier:L", "ui", "ask:process"]
dependencies: ['0194/A', '0194/B']
order: 40
---

## Goal

Every fresh session, a coordinator's or a PM's, starts the same way: the agent hands off with one command, and the board starts the session when it is safe. Nobody else does anything, and going on in the old session cancels it.

Expected size: about 450 lines in 9 files, half of them tests; `src/board/valve.ts` gets shorter.

## Start here

- The parent brief `../brief.md`, "Already decided" 13 to 16.
- `src/board/valve.ts`: `coordinatorUnsafe`, `pmUnsafe`, `watched`, `stepOf`, `resumeMessage`, and the restart over `t3_thread_send` with `freshContext`. `isNewer`, `asking`, `missing` and `manual` exist only because the ask and the hand-off are matched by file name and time.
- `src/commands/handoff.ts`; `src/board/pm.ts` `routeOf` (escalates to the user after 20 minutes); `src/board/t3-mcp.ts` (a run's `startedAt`).
- `.agents/skills/braid/references/handoff.md`; `.agents/skills/braid-pm/SKILL.md`, "Context resets" and "The board's messages".
- `braid inbox show` for 2026-12-13-2hlm, 2026-12-12-075a, 2026-12-06-h4of and 2026-12-09-ke3w: the four cases to replay.
- `docs/decisions.md` and `docs/board.md`, "Long threads": what the valve does and why.

## Change

- `src/commands/handoff.ts`: `--fresh` on 0193/A's `braid handoff`. It opens the request (kind `action`, key `fresh-session`) and prints what happens next; run again, it says the request is already open.
  - `braid handoff <number> --file - --fresh --thread <id>`: writes the hand-off and opens the request in one call. A refused write opens nothing.
  - `braid handoff <number> --fresh --thread <id>`: takes the newest hand-off, if that thread wrote it.
  - `braid handoff pm/<slug> --fresh --thread <id>`: the same for a PM, whose hand-off stays a file on `pm/<slug>`, committed and pushed.
- No board running for this project (or it can't be told): `--fresh` still opens the request, and prints that no board runs, that the session starts by itself once `braid board` runs, and the line the agent ends its turn with: to the user, or to its PM's thread under a PM. The agent never ends the turn as if the restart were on its way.
- `braid handoff <number>` (the read) says when a fresh session has already started from that hand-off, and when, so a second one checks the log and git before doing anything.
- The board's step: for each open `fresh-session` request, start, cancel or leave, as decisions 14 and 15 say; then record it met. It reuses the valve's safety checks and resume message.
- `src/board/valve.ts`: the valve only asks. Its message names the command, and the matching of hand-offs to asks goes.
- `src/board/pm.ts`, `src/board/questions.ts`, the page: the request is nobody's while the board can start it; after 20 minutes of not being able to, it is the user's, in the approved words of 0194/A.
- `.agents/skills/braid/references/handoff.md`, `.agents/skills/braid/SKILL.md`, `.agents/skills/braid-pm/SKILL.md`: `--fresh` replaces the request text, the message to the PM, the PM's queued send, and the untested self-restart.
- `.agents/skills/braid/SKILL.md`, "A reply to an open request": one clause for 0194/B: a correction is recorded with `braid answer --change`. Nothing else: the wake says what to do.
- `docs/decisions.md`: the decision, superseding the parts it changes.
- Shared: `routeOf`, used by the cards, pushes, `braid accept` and the Questions panel; the valve's records in `.braid/broke.json`, read by the card's mark.

## Already decided

- Starts after 0194/B, and after 0193/A (Hand-offs and pause checkpoints leave the PR alone) and 0193/C (Skills: one call for a hand-off and a planning merge) are in `main`. Only the sentences on how a fresh session starts are this strand's; how a hand-off is written and where it lives is 0193/C's.
- Offline, when the hand-off is only kept locally, `--fresh` still opens the request, with the same warning: both are on this machine's record, which its board reads.
- The board is the only sender. The command never sends to T3 itself: a send queued from inside a turn is what crossed before.
- The fresh session doesn't have to close the request; the board has.
- Before a long wait the fresh session starts at once and finds the wait in its hand-off, as today.
- The fresh-session card offers only Dismiss (the parent's decision 17), and the user may still change that: decide it in one place, named in report.md.
- The user chose this knowing it changes skills; the skills must end shorter.

## Out of scope

- When to reset (the borders, the daily rule, the valve's limits), the hand-off's fields, 0179's question of what T3 could take over.

## Failure modes

Each with a regression test:

- The coordinator goes on and withdraws the request, before the board's send or while the send is queued in T3: nothing starts, the queued message is cancelled.
- An answer, a CI wake or the PM's message runs in the thread after the request: the request is withdrawn, the thread is told once, nothing starts.
- The coordinator launched a worker after its request: nothing starts over it.
- The board stops between the send and the record: the new run counts as work after the request, so no second start.
- Two starts for one hand-off end in one session that does the work once: two boards of one project; the board and a fresh-session message someone sent by hand, in either order. A hand-sent start seen first closes the request without a message to the thread; one that comes second learns from `braid handoff <number>` that the hand-off is taken.
- No board runs: the request waits, the agent has said so, and the start goes once a board runs, unless the thread worked in the meantime.
- The braid is held or paused: nothing until the release.
- Signed out, or the send refused: retried at each refresh; the user's after 20 minutes, once; the start still goes by itself when it can.
- The hand-off is refused (a local path in it): no request opens.
- A valve ask or a hand-off request opened before the update: it doesn't restart on its own and doesn't block a new one.

## Completion

- [ ] A coordinator's and a PM's fresh session start from the one command, with no message from the PM or the user
  Proof: tests with a fake T3 for both, from the command to the `freshContext` send; ke3w's case (an idle PM) reaches the user on `main` and doesn't here.
- [ ] No fresh session starts over work already begun
  Proof: the crossings of 2hlm, 075a and h4of replayed as tests, each red on the old path, and every failure mode above.
- [ ] With no board running, the agent and the user know it at once
  Proof: a test of the command's output with no board, with one, and when it can't be told; the skill's text names what to do with that line.
- [ ] A start the board can't do reaches the user once, after 20 minutes, saying what is wrong
  Proof: a test with a clock for signed out and for a refused send; screenshots of the card on the demo board at desktop width and 390 px match 0194/A's frame 7.
- [ ] What T3 does with a `freshContext` send to an idle thread, and whether a queued one can be cancelled, is known before it is relied on
  Proof: T3's tool descriptions and the board's existing restarts, cited in report.md; what only a live T3 could show stands under "Assumed or not checked" for the PM's live check.
- [ ] The braid and braid-pm skills have fewer words than before this strand
  Proof: `wc -w` before and after in report.md; no sentence still tells a PM to send a fresh session (`rg freshContext .agents/skills`).
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
