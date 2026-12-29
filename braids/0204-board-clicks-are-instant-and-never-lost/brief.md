---
id: '0204'
title: "Board clicks are instant and never lost: the git work happens behind them"
status: Working
labels: ["kind:goal", "ui"]
dependencies: []
related: ['0097', '0135', '0194', '0202', '0208']
delivery: epic
---

## Goal

The user clicks on the board and goes on at once. The board does the git work, the push and the telling of the agent behind the click, and no click is ever lost, left unsent or done twice.

## What the user wants

- The user, 2026-12-25: "sending questions fast, board processes git paperwork. if issue, it returns to the board with error and retry".
- The user, 2026-12-25: "same for snooze and other actions actually. but of course there should be robust not to lose answers and not leave them unsent in any case...".
- The user, 2026-12-25: "yes, we need some kind of "outgoiing" queur or smth. BTW would be nice to see it in the UI if needed".
- The user, 2026-12-25, on planning it right after 0202: "A".
- The user on snooze: "I press and nothing happens".

## How it works

1. **Saved first.** A click goes to the board, which checks what it already knows (a closed request, a private detail in the text), saves the click on this computer and replies. The page shows the result then. Nothing before the reply runs `git`, `gh` or `t3`.
2. **One list.** The saved clicks are the outgoing list, one file per click. A runner in the board works through a project's list in the order of the clicks: write the record, push, tell the agent. A file leaves the list only when all three are done, or the user took it back or closed it.
3. **Done once.** Every click has an id. The record commit it makes names that id, so a try after a crash first looks whether the click is on the record already.
4. **Tried again.** A failed step is tried again by itself: after 5 s, then slower, at most every 5 minutes, with no end. A push that failed is now tried again too: today the commit stays on this computer until somebody's next write.
5. **The agent is told once the record on this computer has the answer**, after the write's own push try, as today. A push that fails doesn't hold the agent back. It is never told before the record has it: its own `braid` commands would still read the question as open.
6. **Refused is not failed.** A click the record refuses (answered by somebody else, no longer held, no programme) isn't tried again: it comes back with the reason, by whom and with what.
7. **Not written after a minute:** the question or card comes back with the answer kept, the reason and Retry, while the board goes on trying.
8. **Merge, Start and Hold** show "under way" until they have really happened.

## What it is built from

No fifth list beside the others. Checked against `main` at 154ae21d, and again at 0d6460a2 before the start:

| Today | After |
| --- | --- |
| `braid-sends` in the browser: what the page knows of its own sends | Only a click the board hasn't confirmed as saved; it leaves the browser then |
| D126's marks on the record: who is still to be told | Stay the only truth for "agent told"; the list reads them |
| A commit kept on the local `braid-records` after a failed push | Stays; the runner pushes it |
| `.braid/hold-delivery.json`: who is still owed a hold or go text | Stays the only truth for holds; the list reads it |
| (none) | `.braid/outgoing/`: the clicks themselves |

So an entry stores the click, its tries and its last error, and works out how far it is from the record, `origin` and those marks. An agent that isn't told on purpose (its braid is held) keeps no entry on the list: the record owes it, as today.

## Already decided

- An opened card still waits for the record on today's `main`: 0202 changed what it shows, not the wait (`submit` in `web/src/sends.ts` awaits the `answer` action, which awaits `boardAnswer`; read in the code). Measured by the PM on this computer's board log: a snooze 8.5 s, an answer 3.7 s.
- **Two computers.** The first answer on `origin` wins; the second comes back with who and what, and can be sent as a change (0194). Two answers given while one computer was offline: the record keeps both and the newest counts, as today (`mergeRecord`); the one that doesn't count comes back too.
- **Two boards on one computer** share the list; a lock lets one work a project's list at a time. It doesn't depend on the limits pause, so clicks go out with `--no-pause` too.
- **Board off:** nothing goes out until it runs again; stopping it finishes the step that runs and says what is still outgoing.
- An answer can still reach an agent twice in the rare cases `docs/board.md` names (T3 took it and never said so). "Done once" is about the record.
- Drop, Close programme, the autonomy change and Promote keep their dialogs, which wait for the check of what runs. They aren't on the list.
- Mockups, desktop and phone, on made-up data: [mockups/outgoing.png](mockups/outgoing.png) ([page](mockups/outgoing.html)). They are part of this plan's approval; B, C and D build them without another stop.
- Related to 0202 (On the board the question stands above its context), merged: this starts from its cards.
- Related to 0194 (Answers can be changed, and the board restarts sessions itself), in `main` as far as this needs it: an answer that came second is sent as its change.
- Related to 0097 (The board never waits on git or t3): its reply before the send (0097/E) and its threads for actions are what this builds on.
- Related to 0208 (A slipped tap on the phone can be taken back), in `main`: on the phone an answer, Acknowledge or Dismiss waits 5 seconds with Take back in the page. The click is saved when that wait ends, or at once when the page is hidden, so nothing reaches the outgoing list before. The wait, its large Take back and the ignored taps stay as they are. Typed answers and Snooze don't wait.
- 0215 (On the phone one tap never sends an answer, PR #850) and 0217 (On the phone the page scrolls inside itself, so the address bar stays put, PR #849) go into `main` before this braid, with a third fix that draws only the chosen view on the phone. They touch `web/src/App.tsx`, `waits.ts`, `Questions.tsx`, `Limits.tsx` and `src/board/tap.ts`. 0215 replaces 0208's 5 second wait by a Send button: from then on that holds, not the line above. This braid takes in `main` before 0204/D if they are there by then, and again before its final PR.
- Related to 0135 (Work at the pace of the usage), in `main` with 0135/K and 0135/N: the line's take asks for a free place, a held braid stands dimmed in its line, Working has positions. 0204/C builds on that and waits only for 0204/B. The board's `pace-goes-back` setting writes one local file, no git: it isn't a click for the list.
- 0205 (The board has no Needs You lane), an outline: it touches the same pages and starts after this braid is in `main`. This braid adds nothing that depends on that lane.
- 0201 (The usage figures can be trusted), running: the metrics pages; the only shared files are `src/commands/board.ts` and `docs/board.md`, in other parts. Whoever merges second takes in `main`.
- 0101 (The update story) is before this in the line. The list's rule for an update (0204/A) is written so that 0101 has nothing to add for it.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

Two trials until 2027-01-01 (the PM's Go, 2026-12-27):

**Decide inside the braid.** Decide, log it (`Decided:`) and go on. Ask the PM only when it:

- touches another braid, a shared file or a shared machine;
- changes a format or command others use, or goes against a recorded decision;
- loosens the goal or a Completion box;
- can't be undone, or concerns security, lost data or anything sent outside;
- needs something missing (data, a machine, access, an environment);
- would mean going around a check that refuses;
- still fails after three fix rounds.

What only the user can answer (how something should look or behave for them) goes straight to the user, not through the PM.

**Fewer messages.** Message the PM only for: a request; a finding, risk or change that touches another braid, a shared file or a shared machine; a changed plan or next step; the braid done, dropped, stopped or ready for `main`. A merged strand needs none; other news goes into the log. At a strand's start, name in the log the files other braids may change too. Don't answer what asks nothing.

## Out of scope

- `braid ask` handing an agent's question to the running board the same way: not now, noted as an idea (the PM, 2026-12-26, green-acorn-27cx).
- Clicks made in a chat or on the command line.
- Making the git work itself faster.

## Completion

- [x] A click on Answer, Acknowledge, Dismiss, Snooze, Queue, the order, Hold or Release shows its result without waiting for `git`, `gh` or `t3` (one exception, the user, 2026-12-27, soft-bridge-cell: a second answer after a failed try of the first may wait up to 10 s for `git`)
  Proof: tests with a `git`, `gh` and `t3` that never answer: each action still replies within 1 s and the page's data shows the result; they fail on `main`. After the install, the board's log of the PM's live check shows the reply times.
- [x] No click is lost, left unsent or done twice when the board stops, crashes or is updated at any step
  Proof: 0204/A's and 0204/C's tests that stop the board after each step and start it again; the record then has the click once.
- [x] What fails comes back with the answer kept, the reason in words and Retry, and the Outgoing line shows what is owed
  Proof: 0204/B's page tests and screenshots beside the approved mockups, desktop and phone.
- [x] Merge, Start and Hold show under way until they have happened
  Proof: 0204/C's and 0204/D's tests and screenshots.
