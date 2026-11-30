---
id: '0086/K'
title: "T3 approvals and questions become requests"
status: To Do
labels: ["kind:story", "tier:L", "ui", "ask:data"]
dependencies: []
order: 65
---

## Goal

A thread waiting on the user in T3 (a permission prompt, or a question asked in T3) becomes a request the user sees where they now look: the Requests tab, the Questions panel, the badge and Needs You. The request opens the thread in T3, where the user approves or answers. The PM is told too. The user added this to 0086 (thirsty-button-8uy8, A: "add to 0086 now") after the 0089/D worker sat about 5 hours on a T3 permission prompt. The board showed only a Needs You card ("An agent asked a question: answer it in its thread"), which the user, watching only the Requests tab and the Questions panel, never saw. The banner said "none needs you" while Needs You counted 1.

Expected size: about 500 lines in 12 files, tests included.

## Start here

- The parent brief `braids/0086-board-lanes-collapse-held-lane-hold-all/brief.md`, "Already decided", with the user's design for this strand (the line beginning "T3 approvals and questions").
- How the board reads T3 today: `src/board/t3.ts` (the snapshot, the `t3` CLI reads), `src/board/t3-mcp.ts` (the signed-in MCP client from 0080; its `thread.needs_input` event), and where the card's "An agent asked a question" need comes from in `src/board/model.ts`.
- The request record: `src/braids/requests.ts` (`Request`, its kinds, `valid` or its reader, the `met` ending), `src/board/wake.ts` (how the board closes a request whose "done when" holds), `src/commands/requests.ts`.
- Where requests show: `web/src/Questions.tsx`, the Requests tab and the badge in `web/src/App.tsx`, the programme card (`src/board/programme.ts`, `ProgrammeCard`), the banner that says how many need the user.
- Pushes: `src/notify/message.ts` (since 0086/J: no click link, a Thread button only, never the token or a board address).
- 0086/E's and 0086/F's report.md: what the board reads of each thread of an open braid (workers, recorded threads, coordinators, delegated children through T3's live list).

## Change

- Each refresh, the acting board reads T3's pending approvals and questions for every thread of an open braid: a worker, a reviewer or any recorded thread, the coordinator, and a delegated child. Find out what T3 gives, both signed in (MCP) and signed out (the `t3` CLI). If one of them can't show pending approvals, say so in your plan and stop for the coordinator before building on a guess.
- Each pending approval becomes a request of a new kind on the request record, `approve in T3`; a pending question becomes `answer in T3`. The fields:
  - Text: "A worker waits for your approval to run a command"; for a question, its own text.
  - Who: "PM of <programme> · braid <n> <title> · <role> of <strand>" for a PM-run braid, otherwise the braid and role.
  - Context: the command, cut short, and "stopped since <time>".
  - One action: "Open the thread in T3 ↗", the thread link. There is no approve button in braid.
  - It closes by itself (`met`, by the board) when T3 no longer shows the pending request.
  - One request per pending prompt, never a duplicate across refreshes.
- It shows like any request: in the Requests tab, the Questions panel, the badge and the Needs You lane, in a group "Waits for your approval in T3".
- The programme card says "The PM needs you: a worker of <n> waits for your approval in T3 (<age>)". The PM thread is woken by it, like any request to the user from its braids.
- One push per request, with only a Thread button: no Board button, no address, no token (grumpy-cactus-095h).
- The banner counts exactly what the Needs You lane counts, from one source. Add a test that the two can't disagree.
- Wording: "permission" or "approval" for approvals, never "question".
- Read-only towards T3: braid never approves or denies anything.
- The new kind is additive. Check what an older braid's request reader does with an unknown kind. It must keep the rest of the record readable, and must neither drop other requests nor fail; say in report.md how it behaves.
- Tests: each pending kind becomes one request with these fields; it closes when T3 clears it; no duplicates across refreshes; the PM is woken; one push with only a Thread button; the banner equals the Needs You count; an older reader with an unknown kind.

## Already decided

- The user approved this design through the PM (thirsty-button-8uy8, A). No mockups are needed. The user's words: "it should be a request so that I could see it, navigate to the thread that was asking for permission in T3, review it and approve it in T3. But important one is that I should see that PM needs me".
- The new request kind is a data change, decided by the PM: additive, and older readers must tolerate an unknown kind.
- Holds come from 0086/C's reader. A held braid's thread waiting in T3 still becomes a request: the user still has to see it.
- Never touch the F: drive.

## Out of scope

- Approving or answering from braid or the board.
- Interrupting threads (0080).

## Completion

- [ ] Each pending T3 approval or question of a thread of an open braid becomes one `approve in T3` or `answer in T3` request with the text, who, context and "Open the thread in T3" link above, and closes by itself when T3 clears it
- [ ] It shows in the Requests tab, the Questions panel, the badge and Needs You (group "Waits for your approval in T3"); the programme card says the PM needs the user, and the PM is woken
- [ ] One push with only a Thread button; the banner and the Needs You count come from one source, with a test
- [ ] An older reader tolerates the new kind (report.md says how), and braid never approves or denies in T3
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
