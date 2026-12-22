---
id: '0086'
title: "Board lanes collapse, Held lane, Hold all"
status: In Progress
labels: ["kind:story", "tier:L", "ui"]
dependencies: []
related: ['0077', '0080', '0083']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, row P5. The board says truthfully what works, what is held and what is left: every lane collapses like Done; braids under a deliberate hold sit in a Held lane with the reason, who held them and what they wait for, and leave the Working counts; Hold (with a reason) and Go on a braid's card and on a programme; one Hold all that really holds every working thread; finishing a programme is the user's act; the provider chips, the limits panel, `braid limits` and the `limits:` thresholds speak of what is **left**, not what is spent. For the user, who runs several projects from the board.

Expected size: about 2500 lines in 35 files over eleven strands, tests included.

## Start here

- The programme row P5 in `pm/autonomous-dev-machine.md` on branch `pm/autonomous-dev-machine`: the goal as the user gave it, quoted below.
- Inbox ideas 2026-11-24-4bwm (derive holds and plan row states), 2026-11-24-l3l3 (Held/Paused and Working groups in the programmes panel), 2026-11-25-b1yb (a hold that doesn't hold: the audit), 2026-11-25-s5o8 (finishing a programme), on branch `braid-inbox` under `ideas/`; leftovers 2026-11-22-7ija, 2026-11-22-yd2t, 2026-11-23-qap7 under `leftovers/`.
- `src/braids/pauses.ts` (the pause and hold record, `.braid/pauses.json`), `src/commands/pauses.ts` (`braid pause`, `braid resume`), `src/braids/plan.ts` (the plan file's `hold:` and `state:`), `src/board/programme.ts` (`heldPauses`, the programme card), `src/board/steerer.ts` and `src/board/steer.ts` (the board's pause by code: targets, texts, the reply count), `src/board/pm.ts` (`routeOf`), `src/board/model.ts` (`LANES`, the lane of a card), `src/braids/limits.ts` and `src/board/limits.ts` (thresholds and chips), `web/src/App.tsx`, `web/src/Limits.tsx`, `web/src/Questions.tsx`.
- `docs/board.md` ("Provider limits", "The board pauses and resumes", the pause mark), `docs/cli.md` ("Pauses", "Provider limits"), `docs/decisions.md` D90, D108, D109, D118, D119.

## Change

- 0086/A: mockups on the board's test data of every UI change below; the user approves before anything is built.
- 0086/B: limits as what is left: `limits:` in the "left" form, `braid limits`, chips, meters and the limits panel; leftovers qap7 and 7ija.
- 0086/C: one hold record: `.braid/pauses.json` is the one place a hold lives, with reason, who and what it waits for; a programme's hold is recorded there per braid and the plan's `hold:`/`state: held` is no longer a second source (4bwm, yd2t).
- 0086/D: every lane collapses; the Held lane; the counts leave held and paused braids out; a forwarded request on a held or paused braid shows in the Questions panel marked held, with no push.
- 0086/E: Hold (with a reason) and Go on a braid's card and on a programme card; the board tells the coordinator or the PM by code.
- 0086/F: Hold all, from the board and the CLI (b1yb).
- 0086/L: merge `main` into the braid after the hold (0080, 0132 and the skill changes since 0086/D), conflicts resolved, before K.
- 0086/K: T3 approvals and questions become requests: a thread waiting on the user in T3 shows as a request (Requests tab, Questions panel, badge, Needs You), opens the thread in T3, and tells the PM.
- 0086/G: finishing a programme: the user closes it, the record says who and when, a Finished group and a Held/Paused group in the programmes panel (s5o8, l3l3); plan row states derived from the lanes (4bwm).
- 0086/J: Long turns, quieter nudges and pushes: the Long turn mark and declared long runs; no idle nudge while a coordinator waits on a PR it watches; growing gaps between reminders; pushes open in ntfy with a Thread action (no Board button, grumpy-cactus-095h).
- 0086/H: the braid skills: a hold is stronger than queued or woken work; the PM records holds where the board reads them and asks once to close a finished programme.
- 0086/I: the docs as a whole.

## Already decided

- Order (the PM, 2026-12-06): 0086 resumes only after 0132 (Metrics) has finished, its final PR merged. 0086/L merges `main` first; each later strand that touches the board merges `origin/main` again before its PR if `main` moved (0132/F adds a Metrics page to the board).
- The hold record (the PM, snowy-rabbit-r7zc): its new optional fields with `by` kept in today's values are approved; 0086/C shows the older-reader check in its report. 0086/H's PR goes to the PM for the user's merge.
- The goal, as the user gave it (P5, quoted; binding): "Every lane collapses like Done. A Held lane for braids under a deliberate hold, with the reason, who held them and what they wait for. A Hold button with a reason, and Go, on a braid's card and on a programme; the board tells the coordinator or the PM (idle: `t3 thread send`; busy: 0064's steering)."
- The user, 2026-11-23: "in provider usage I want to see how much left, not how much spent, so opposite to what's now": e.g. "S 85% · W 20%", and "You can even exclude the word "left" to not take space"; the bar shrinks towards the threshold; the tooltip says "left"; `braid limits` text the same.
- The user, 2026-11-23: "threshold also should be how much left. E.g. at 5% left hold": `limits:` in BRAID.md says the remaining share at which agents hold (e.g. session 3% left, weekly 5% left); the docs, `braid limits` and the board use that form. How the old form is read is the coordinator's call, decided in 0086/B's brief.
- The user, 2026-11-26: "we start with fully filled indicator and it goes from right to the left ... until it hits the pause threshold".
- The user, 2026-11-26 ("it seems that I have like 13 braids working which is not true"): the project row's "working" and the Working lane's count leave out held and paused braids, which sit in the Held lane with their own count; a held card no longer sits in Working.
- The user, 2026-11-27 ("2. E"): a request forwarded to the user on a held or paused braid shows in the Questions panel marked held, with no push (today `routeOf` in `src/board/pm.ts` keeps it with the PM until resume; two forwarded requests of another project were hidden that way).
- Idea s5o8 (the user, 2026-11-25): "for us there is no way to say that the program is finished. Usually I think it should be the user action." The PM asks once when every row is done; the user closes it from the programme card or by answering; a CLI call records it with who and when; the panel gets a Finished group, collapsed by default, beside a Held/Paused group (l3l3).
- Closing a programme (the PM, snowy-rabbit-r7zc, 2026-11-28: "A. Approve, with the close as a request record"): the close is a request on `braid-requests`, like any answer. When every row is done the PM asks `braid ask pm/<slug> "<programme> is finished: close it?"` with Close and Not yet; the user's Close, from the card's button or by answering, is the record with who and when; `braid programme close <slug>` records the same when no question is open. The board reads a programme as finished from that record (or an older plan's own `state: done`), so nobody but the PM writes the PM's branch.
- Idea b1yb: one Hold all that records per project, reaches every working thread and child by code, counts the threads' own "Held", shows who still works, and never lets the board resume or nudge a held braid.
- Fable's review (4bwm): derive the hold from one place, don't add a third; plan row states could be derived from the lanes.
- Programme rules (the user): "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to reliable calls like with requests". So a hold is one record kind in `.braid/pauses.json`, sent and counted by code with the pause machinery 0074/C built; no new store.
- Added on Go (the user, 2026-11-28, sent by the PM): a "Long turn" mark in the attention lane for a turn running far longer than usual (0086/A draws it, 0086/J builds it); no idle nudges while a coordinator waits on a PR it watches, and fewer hourly reminders (0086/J).
- The user approved 0086/A's mockups (noisy-window-y3af, 2026-11-29: "approved, with corrections for the build (no new mockups)"). These answers bind B to G:
  - Lane order: Needs You, To Review, Working, Held, To Do, Done (Held right of Working).
  - To Review holds only what waits on the user's own review: not an item the PM is still checking, and not one that will never reach the user. Those show elsewhere, for example in Working with a "PM checking" mark.
  - Q1 (muddy-candle-09u1), A: a held braid with a PR to merge or a question for the user sits in Held with a mark, and its question stays in the Questions panel.
  - Q2 (proud-bridge-4ni7), the user's own answer: only Needs You and To Review start open; Working, Held, To Do and Done start collapsed ("the user mostly wants to see where they are needed").
  - Q3 (cheerful-pillow-iq75), A: braids paused for a provider limit sit in Held under their own heading, "Paused for a limit".
  - Q4 (green-river-lknf), A: the programmes panel's Working group starts collapsed, like Held/Paused and Finished.
  - Q5 (thirsty-wagon-98fn), A: chips on one line, `S 85% · W 20%`, with a bar under each number (frame 9a).
  - Q6 (snowy-piano-e4tv), A: the user's Go on a braid the PM holds releases it and tells the PM and the coordinator.
  - Q7 (fresh-table-s3xy), A: Go all releases only the holds that Hold all made; earlier holds and limit pauses stay.
  - Q9 (snowy-cactus-z8rz), B: one push when a thread is first flagged Long turn.
  - Q8 (thirsty-kettle-17lp): a fixed 60 min for every thread. Added by the user (through the PM, 2026-11-29): declared long runs: a worker, runner or coordinator that starts a long job declares its expected runtime plus a margin (a `braid` command or a flag on the thread's record), and the mark stays off until then; a hang past it still shows. 0086/J builds the Long turn, not 0086/D.
- The user, purple-pencil-b8qo (A), through the PM 2026-11-29: tapping a braid push opens it in the ntfy app, not T3: drop the click link and put a "Thread" ntfy view action under each push. Never put the board's session token in a push. The user, grumpy-cactus-095h (C), 2026-11-30: no Board button, so no board address (Tailscale or local) goes into a push. 0086/J builds it.
  - As drawn: Hold appears only on braids that have a thread; a braid moves to Held as soon as Hold is pressed, and its card lists the threads still working; a Long turn only shows a mark (no interrupt, no new buttons).
- Out to 0080 (P27, held on the user's sign-in mockup verdict q-nxp6) and 0083's T3 read findings: Hold interrupting every running thread found through T3's thread list, Resume retrying until T3 answers, MCP events instead of the 30 s poll, the sign-in expiry warning. P5 works with today's `t3 thread send` (a send to a busy thread queues behind its turn) and leaves a seam for 0080: one function that delivers a hold or go text to a thread, which 0080 can replace by an interrupt.
- UI items: mockups on the board's own test data first (`src/board/demo.ts`, `braid board --demo`, never port 7800 or the real `~/.braid`); the worker stops for the user's look before building (0086/A; B, D, E, F and G build what it approved).
- T3 approvals and questions (the user, thirsty-button-8uy8, A: "add to 0086 now", 2026-11-30, through the PM): each pending T3 approval or question of a thread of an open braid becomes a request, "approve in T3" or "answer in T3" (recorded as `kind: action` with a T3 done-when, no new kind: the PM, early-spoon-capu, A, 2026-12-06), with one action, "Open the thread in T3", closed by itself when T3 clears it; it shows in the Requests tab, the Questions panel, the badge and Needs You; the programme card says the PM needs you and the PM is woken; one push with only a Thread button; the banner counts what Needs You counts, from one source; "permission" or "approval", never "question", for approvals; braid never approves or denies. The new request kind is a data change decided by the PM (additive; older readers must tolerate an unknown kind). No mockups: the user approved the design as shown. 0086/K builds it.
- The user's rule (through the PM, 2026-11-29), for every worker and reviewer: never go to the F: drive: no reads, listings, temp or gate folders, writes or deletes there. Every temp folder stays on C: (the default temp folder or the worktree).
- Subagents get no parent context: each brief says what its worker needs.
- A clear user answer to an open request is recorded first (`braid answer`).
- Related to 0077 (The board stays fast under load, on `braid/0077-the-board-stays-fast-under-load`): it changes the board's read path and the programme card count (0077/E) and merges into `main` first; 0086 merges `main` into its braid branch before its final PR, and before 0086/D if 0077 has merged by then.
- Related to P31 · 0084 (Several open questions per item, planned on `plan/several-open-questions`): it changes the cards and the Questions panel and merges into `main` before 0086's final PR; its coordinator tells this one what it changes; 0086 merges `main` before its final PR.
- Related to 0080 (The board talks to T3 directly, on `braid/0080-the-board-talks-to-t3-directly`, held) and 0083 (How braid can read T3 lightly, running): they change the board's T3 connection; 0086 doesn't wait for them and only leaves the seam above.
- P30 · 0085 (braid clean works in repos with submodules) runs at the same time; it touches `braid clean`, not the board.

## Out of scope

- Signing the board in to T3, interrupts through T3's API, MCP events, the sign-in expiry warning (0080, 0083).
- Changing the provider-limits pause and resume rules themselves (0074) beyond reading thresholds as what is left.
- Disk use on the board (P26), several open questions per item (P31).

## Completion

- [x] Every lane collapses and opens like Done; held and paused braids sit in a Held lane with the reason, who held them and what they wait for, and the Working counts leave them out
- [x] A braid's card and a programme card have Hold (with a reason) and Go; the hold is recorded in `.braid/pauses.json` and the coordinator or PM is told by code
- [x] Hold all holds every working thread of the chosen projects by code, counts the threads' own Held replies, shows who still works, and the board never resumes or nudges a held braid
- [x] A programme's hold lives in one place the board reads; a hold set only in the plan file no longer lets a limit pause through (yd2t)
- [x] The user closes a finished programme from its card or by answering; the record says who and when; the programmes panel has Finished and Held/Paused groups, collapsed by default
- [x] A request forwarded to the user on a held or paused braid shows in the Questions panel marked held, with no push
- [x] A thread of an open braid waiting on a T3 permission prompt or question shows as a request (Requests tab, Questions panel, badge, Needs You, the programme card saying the PM needs the user) that opens the thread in T3, closes by itself when T3 clears it, pushes once with only a Thread button, and is never approved or answered by braid; the banner counts what Needs You counts (0086/K)
- [x] The chips, the limits panel and `braid limits` show what is left, the meters start full and shrink to the threshold, and `limits:` reads in the "left" form; leftovers qap7 and 7ija are fixed
- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated (0086/I)
- [x] The gate command from BRAID.md passes

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
