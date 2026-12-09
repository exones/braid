---
id: '0086/K'
title: "T3 approvals and questions become requests"
status: To Do
labels: ["kind:story", "tier:L", "ui", "ask:data"]
dependencies: ['0086/L']
order: 65
---

## Goal

A thread waiting on the user in T3 (a permission prompt, or a question asked in T3) becomes a request the user sees where they now look: the Requests tab, the Questions panel, the badge and Needs You. The request opens the thread in T3, where the user approves or answers. The PM is told too. The user added this to 0086 (thirsty-button-8uy8, A: "add to 0086 now") after the 0089/D worker sat about 5 hours on a T3 permission prompt. The board showed only a Needs You card ("An agent asked a question: answer it in its thread"), which the user, watching only the Requests tab and the Questions panel, never saw. The banner said "none needs you" while Needs You counted 1.

Expected size: about 500 lines in 12 files, tests included.

## Start here

- First: if `origin/main` has commits touching the board (`src/board/`, `web/src/`) that the braid branch lacks (0132/F's Metrics page may land after 0086/L), merge `origin/main` into your branch before coding and resolve its conflicts in this PR.
- The parent brief `braids/0086-board-lanes-collapse-held-lane-hold-all/brief.md`, "Already decided", with the user's design for this strand (the line beginning "T3 approvals and questions").
- How the board reads T3 today: `src/board/t3.ts` (the snapshot from the `t3` CLI; each thread's `pending` is only T3's `pendingRequestCount`), `src/board/t3-mcp.ts` (the signed-in read over MCP since 0080/F, its `thread.needs_input` event), and `src/board/model.ts`, where `pending > 0` becomes the card's "An agent asked a question" need.
- What T3 offers beyond a count: T3's MCP server has a `t3_pending_request` tool (seen in agents' tool lists on 2026-12-06; not checked whether the board's sign-in may call it or what it returns). docs/board.md, "First sign-in and checking it", says how the board signs in.
- The request record: `src/braids/requests.ts` (`KINDS`, the reader that skips a record it can't read, the `doneWhen` forms `answered`, `pr:`, `braid:`, `time:`), `src/board/wake.ts` (how the board closes a request whose "done when" holds), `src/commands/requests.ts`.
- Where requests show: `web/src/Questions.tsx`, the Requests tab, the badge and the banner in `web/src/App.tsx`, the programme card (`src/board/programme.ts`).
- Pushes: `src/notify/message.ts` (since 0086/J: no click link, a Thread button only, never the token or a board address).
- 0086/E's and 0086/F's report.md: which threads of an open braid the board reads (workers, recorded threads, coordinators, delegated children through T3's live list).

## Change

- Each refresh, the acting board reads T3's pending approvals and questions for every thread of an open braid: a worker, a reviewer or any recorded thread, the coordinator, and a delegated child. Find out what T3 gives signed in (MCP, `t3_pending_request` first) and signed out (the `t3` CLI). If either can't show what is pending (only a count), say so in your plan and stop for the coordinator before building on a guess; a count alone still makes one request per thread with the generic text.
- Each pending approval becomes a request, "approve in T3"; a pending question, "answer in T3". The record form is in "Already decided": `kind: action` with a T3 done-when. The fields:
  - Text: "A worker waits for your approval to run a command"; for a question, its own text.
  - Who: "PM of <programme> · braid <n> <title> · <role> of <strand>" for a PM-run braid, otherwise the braid and role.
  - Context: the command, cut short, and "stopped since <time>".
  - One action: "Open the thread in T3 ↗", the thread link. There is no approve button in braid.
  - It closes by itself (`met`, by the board) when T3 no longer shows the pending request.
  - One request per pending prompt, never a duplicate across refreshes or board restarts.
- It shows like any request: in the Requests tab, the Questions panel, the badge and the Needs You lane, in a group "Waits for your approval in T3"; it replaces the card's generic "An agent asked a question" need.
- The programme card says "The PM needs you: a worker of <n> waits for your approval in T3 (<age>)". The PM thread is woken by it, like any request to the user from its braids.
- One push per request, with only a Thread button: no Board button, no address, no token (grumpy-cactus-095h).
- The banner counts exactly what the Needs You lane counts, from one source. Add a test that the two can't disagree.
- Wording: "permission" or "approval" for approvals, never "question".
- Read-only towards T3: braid never approves or denies anything.
- Shared: the request record and its reader (`src/braids/requests.ts`), used by every braid command that reads requests, the board, the PM and older braid versions reading `braid-requests`; the banner and Needs You count in `web/src/App.tsx`; the push builder `src/notify/message.ts`. In report.md's Impact, say what changes for each.
- An older braid's request reader must keep the rest of the record readable with the new requests in it, and must neither drop other requests nor fail; say in report.md how it behaves.

## Already decided

- The user approved this design through the PM (thirsty-button-8uy8, A). No mockups are needed. The user's words: "it should be a request so that I could see it, navigate to the thread that was asking for permission in T3, review it and approve it in T3. But important one is that I should see that PM needs me".
- The record form (the PM, early-spoon-capu, A, 2026-12-06, by the user's no-new-state rule): no new kind. A T3 approval or question is a request of the existing `kind: action` with a new `doneWhen` form naming the T3 thread and its prompt (the board meets it when T3 no longer shows the prompt). "Approve in T3" and "answer in T3" are its text and group, not kinds. An older braid reads and shows it but never closes it by itself; say so in report.md.
- Holds come from 0086/C's reader. A held braid's thread waiting in T3 still becomes a request: the user still has to see it.
- Never touch the F: drive.

## Out of scope

- Approving or answering from braid or the board.
- Interrupting threads (0080/E does it on a hold).

## Plan

Step 1 found that T3 shows approvals only as a count, signed in and signed out; the PM chose to build on it (gentle-violin-4jae, A).

What T3 gives (2026-12-06, log `Found:`):
- Signed out (`t3` CLI): `t3 thread show --json` gives `pendingRequestCount` only. No CLI command lists pending requests.
- Signed in (MCP): `t3_pending_request list` lists question ids only; its own description says "approvals are not listed". `read` gives one question by id (not observed: nothing was pending). `t3_thread_read` gives `pendingRequestCount` only. Not checked: whether the board's sign-in session may call `t3_pending_request`.
- So signed out, approvals and questions can't be told apart. Signed in, approvals = count minus listed questions; an approval has no id, no command and no time.

Proposed build once a form is chosen (option A in the report to the coordinator):
1. `src/board/t3.ts`/`t3-mcp.ts`: per working thread of an open braid (worker, recorded child, coordinator, delegated child), the pending count, plus question ids and text signed in.
2. The acting board files one `kind: action` request per pending prompt with the new `doneWhen` form, keyed so a refresh or restart finds the open one instead of filing again; `wake.ts` marks it `met` when T3 no longer shows the prompt.
3. Model and web: group "Waits for your approval in T3", replacing the generic "An agent asked a question" need; banner and Needs You count from one function; programme card line; PM wake; one push with a Thread button.
4. Tests on a mock T3 (both reads), the old-reader test, docs.

## Completion

- [x] A thread of an open braid waiting in T3 becomes requests (PM, gentle-violin-4jae, A: T3 shows approvals only as a count): one per thread with approvals pending, "A worker waits for your approval in T3" (`doneWhen: t3:<thread>`, met when its approval count is 0); signed in, one per pending question with its text (`t3:<thread>/<request id>`, met when no longer listed); signed out, one per waiting thread with the neutral "waits for you in T3 (an approval or a question)"; each with the who, "stopped since" (when the board first saw it; no command) and "Open the thread in T3" link, found again by an open request with the same doneWhen, and closed by itself when T3 clears it
  Proof: tests on a mock T3 (signed in and signed out) for each pending kind: one request with these fields; none duplicated across two refreshes and a board restart; closed `met` once the mock clears the prompt. The plan's finding on what real T3 returns is in the log, with the command and its output.
- [x] It shows in the Requests tab, the Questions panel, the badge and Needs You (group "Waits for your approval in T3"); the programme card says the PM needs the user, and the PM is woken
  Proof: tests of the model and the programme card on the board's test data; a test that the PM thread gets one wake; a screenshot of the demo board (`braid board --demo`, never port 7800 or the real `~/.braid`) in the item's `run/` folder.
- [x] One push with only a Thread button; the banner and the Needs You count come from one source, with a test
  Proof: a test of the push (one per request, a Thread action, no click link, no address or token); a test that the banner and the lane count read the same function and agree on a mixed set.
- [x] An older reader tolerates the new done-when form (report.md says how), and braid never approves or denies in T3
  Proof: a test reading a record with the new requests through the reader as it is on `main` before this PR: the other requests read unchanged and nothing fails; `rg` over the diff shows no T3 call but reads.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
