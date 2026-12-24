---
id: '0194'
title: "Answers can be changed, and the board restarts sessions itself"
status: Working
labels: ["kind:story", "tier:L", "ask:process"]
dependencies: []
related: ['0190', '0097', '0187', '0135', '0179', '0177', '0191', '0193']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, row P89, for the release candidate. The user can correct an answer in two taps, on the board or with the CLI, and the agent that already got the old answer is told clearly that it changed. Nothing the user typed is lost when a question closes a moment earlier. No fresh session needs the user, or starts on top of work its coordinator already began.

Inbox ideas: 2026-12-06-sa3c (with 2026-12-16-ov41), 2026-11-27-or4x part 1, 2026-12-09-ke3w, 2026-12-13-2hlm part 2 (with 2026-12-12-075a and 2026-12-06-h4of). The evidence per idea is in 0190's triage.md, on its branch.

## Plan

| Strand | What | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0194/A | Mockups on test data: changing an answer, a late answer, a restart that fails. The worker stops until the user approves | task, S, ui | none |
| 0194/B | A closed request takes a new answer: the record, `braid answer --change`, the message to the agent, the board's action | story, L (record, wakes) | 0190/B and 0097/C in `main` |
| 0194/C | The same on the board page | story, M, ui | A, B |
| 0194/D | One path for every fresh session: the agent asks with one command, the board starts it | story, L (restarts, skills), ui | A, B; 0193/A and 0193/C in `main` |
| 0194/E | Docs as a whole | task, S | A to D |

B and D stay two strands: both are tier L, and answers and restarts share no code worth one review.

## Already decided

By the user:

1. From the ten proposed ideas (silly-river-5s8y): "Silver river A but don't take #7"; these are numbers 6 and 9.
2. For the whole programme: "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests".
3. UI: mockups on test data first; the worker stops and the user reviews the design before product code.

By this plan, on changed and late answers:

4. **One mechanism, no new state.** A new answer to a closed request is one more `answered` event on the same record. The newest closing event already decides a request's state (`parseRecord`, `closing`), so earlier answers stay in the history and nothing else is stored. A late answer (the request was withdrawn or met a moment earlier) is the same event.
5. **What can be answered again:** a request the user or the PM answered, acknowledged or dismissed, and one that was withdrawn or met. Not a wait, and not a T3 approval, which is answered in T3.
6. **Who:** the user can change any answer, the PM's too. The PM can change only its own (`--from pm --reason`), never the user's. An agent may record the user's correction given in chat, as it records an answer today.
7. **What a changed answer means when the old one was acted on.** braid undoes nothing and says so. Before the user confirms, they see what braid knows: who closed the request, with what and when; whether the agent was told, and when; whether its thread has worked since; whether the item's PR has merged or the item is Done. Then, when the agent had the old answer, one fixed sentence (braid can't tell what else the agent did and undoes nothing) and one line saying what the agent will be told to do. An agent that never had it did nothing with it, so the sentence is left out.
8. **What the agent is told:** the new answer, the old one and when it was given, then: stop work that rests on the old answer; undo only what is still yours and unmerged; for anything merged, deleted or sent, say what happened and what putting it right would take, and wait for the user's word. If the old answer never reached the agent, it gets only the new one, as a normal answer.
9. **The one irreversible step braid runs itself is guarded:** `braid accept --merge` refuses while a changed or late answer on that item hasn't reached its asking thread.
10. **Two taps:** Change on the answer, which shows the facts of decision 7 above the options, then the new option, which sends. No further dialog. This amends D118 ("no undo"): the first answer still goes at once.
11. A second person or tab can't overwrite an answer they didn't see: the page sends the time of the answer it showed, and a newer one refuses the change and shows itself.
12. A programme's close (`programme-close`) follows its newest answer, so changing Close to Not yet reopens it.

On fresh sessions:

13. **One path.** Whoever needs a fresh session, a coordinator or a PM, asks with `braid handoff … --fresh`: a coordinator in the call that writes its hand-off, a PM after committing its file (0194/D has the forms). It records an ordinary request with the key `fresh-session`, and the running board starts the session. The PM sends none, and the size valve only asks for the hand-off: its own memory of "a newer hand-off than the ask" goes.
14. **The open request is the only memory.** Going on in the old session means withdrawing it, and then nothing starts. Right before the send the board reads the request and the thread again. It sends only when the request is open, the thread is idle with nothing queued, no agent of the braid runs, and the braid isn't held or paused.
15. **Work after the request cancels it.** If the thread ran again after the request was opened (an answer, a CI wake, the PM's message), the board withdraws the request and tells the thread once, instead of starting over its work. A send still queued in T3 when the request is withdrawn is cancelled there (`t3_queue`).
16. **The user is asked only for what only they can do.** While the board can't start the session (signed out of T3, or the start keeps failing) for 20 minutes, the request reaches the user and says so in plain words: what is wrong, and that the session starts by itself once it is fixed. The PM is not asked in between. With no board running nobody can start it or escalate it, so the command itself says so and the agent passes it on in its last message (0194/D).

The design (0194/A), approved by the PM in the user's absence on 2026-12-23 (warm-piano-ctng), on the user's word to decide what is easy to undo:

17. The choices: the bottom line with Change stays 2 minutes; the change card always shows the text field; unsent text of a closed question stays in its card until sent or discarded; the fresh-session request offers only Dismiss; withdrawn and met questions are not listed under Decided.
18. The user sees the mockups afterwards and may still change them, so each of these choices is built to be changed in one small place. No final PR goes into `main` before the user has seen the design.
19. 0194/B goes into `main` ahead of the rest, as an early PR of its own (the PM, 2026-12-23), so that 0093/B, 0191/A and 0190/I build on it. It carries 0194/B and files under `braids/`, nothing of the page, and its text says that the user hasn't seen the design. Decision 18 doesn't hold it. 0194/B changes no skill, so that nothing in it waits for the user.

Related braids:

- 0190 (Sweep #3, on `braid/0190-sweep-3-the-bugs-among-the-ideas-and-the`): 0190/B rewrites the marks and sends in `src/board/wake.ts` and `notices.ts` (PR #668), 0190/C small parts of the board page. All code strands here start after 0190/B is in `main`; 0194/C also after 0190/C. Both come to `main` with 0190's early PR (the PM).
- 0097 (The board never waits on git or t3, on `braid/0097-the-board-never-waits-on-git-or-t3`): 0097/C makes the request writes start fewer git processes. The code strands start after it is in `main` and keep its pinned count. 0097/E later changes how fast the `answer` action replies; whichever merges second takes the other in.
- 0187 (Sweep #2, on `braid/0187-sweep-2-the-small-unowned-fixes`): 0187/D changes the hold dialogs of the page; 0194/C starts after it is in `main`, with 0187's final PR.
- 0191 (Braid numbers never clash, and the record branch is braid-records, on `plan/numbers-and-records`): it renames the branch these requests live on. Nothing here names the branch in new code except through its constant; the order doesn't matter.
- 0193 (An accepted change stays accepted, and squash merges work, being planned): agreed with its coordinator on 2026-12-23, so `braid handoff` and the skills change once. 0193/A builds `braid handoff <number> --file -`, which writes a coordinator's hand-off to the record branch and reads the newest from there and from older files on braid branches; 0193/C changes the skills' sentences on how a hand-off is written and where it lives. 0194/D adds `--fresh` and changes the sentences on how the fresh session starts. 0194/D starts after 0193/A and 0193/C are in `main`.
- 0135 (Work at the pace of the usage, on `braid/0135-work-at-the-pace-of-the-usage`): 0135/C edits the wake path later and takes this in from `main`.
- 0177 (Context size on the board, on `braid/0177-context-size-on-the-board`): it adds fields to the valve's usage read; 0194/D changes what the valve does after its ask. Whichever merges second takes the other in.
- 0179 (Spike: T3's new wake features against braid's own, on `braid/0179-spike-t3-s-new-wake-features-against`): verdicts only, no code. Its row on `freshContext` sends should judge the path built here.

## Limits

- Start: the mockups (0194/A) as soon as the braid starts. The code strands wait for the merges named above.
- Models: Claude_Everix / claude-opus-5-6 / effort=medium for tier L; Claude_Everix / claude-sonnet-5-6 / effort=medium for the other workers and for reviewers (the PM's word, instead of BRAID.md's Cursor reviewer).
- Never test against the real board, T3, home folder or record branch: demo board, fake T3 and scratch clones only. Never drive F:, never the clipboard. No worktree while C: has under 30 GB free.
- No older braid version needs support, but records already written must load.

## Completion

- [ ] The user can correct an answer in two taps from the answer, and with `braid answer --change`, and sees first what was already done with the old one
  Proof: 0194/C's page test and screenshots at desktop width and 390 px count the taps on the demo board; 0194/B's CLI tests; all green in CI on the final PR's head.
- [ ] The agent that got the old answer is told that it changed, from what to what
  Proof: 0194/B's wake tests on the final PR's head, with the old answer delivered, not delivered, and held back.
- [ ] Nothing the user typed is lost when its question closes first
  Proof: 0194/C's test closes a question while text is typed and while it is being sent; the text is still there, also after a reload, and reaches the fake T3.
- [ ] No fresh session needs the user or the PM, and none starts over work already begun
  Proof: 0194/D's tests replay the crossings of 2hlm, 075a and h4of and the missed start of ke3w; each fails on `main`.
- [ ] The user has seen the design, and what they changed is built
  Proof: the user's words in the braid's log, before the final PR.
- [ ] The braid and braid-pm skills together are shorter than before
  Proof: `wc -w` over both skill folders on `main` and on the final PR's head, in report.md; more words fails.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
