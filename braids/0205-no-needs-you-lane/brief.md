---
id: '0205'
title: "The board has no Needs You lane: what waits for you is in the Questions panel"
status: Working
labels: ["kind:goal", "ui"]
dependencies: []
related: ['0135', '0202', '0204', '0208', '0209', '0183']
delivery: epic
---

## Goal

The user finds everything that waits for them in one place, the Questions panel. The lanes only say how far the work is, and an alarm goes first to the agent that can act on it.

Expected size: about 2,800 lines in 75 files over five strands, tests included, mockups not counted.

## What the user wants

- The user, 2026-12-25: "lately I find Needs You lane a bit useless... most of questions go via PM, so no braid is ever there. and what's shown I don't need to answer. So I always keep it closed".
- The user, 2026-12-25: "maybe it was not such a great idea after all...".
- The user, 2026-12-25, on wooden-guitar-yncw (Should the board lose its Needs You lane?): "A. Remove the lane (recommended)". What A said: the Questions panel is the one place for what waits for you, merges included; each card stays in its real lane, with a mark when you owe it an answer or something broke; an alarm goes to the coordinator or the PM first, and reaches the panel only when nobody acts on it in time, or at once when the braid has no PM.

## How it works at the end

1. **One place.** The Questions panel holds the questions, the merges, and the alarms nobody acted on. Its count is the only "for you" number: the header, the phone's Requests tab and the programmes show the same one.
2. **The card stays where it is.** Working, Queued, Held, Not started or Done, with one of two marks: "waits for you" (a click opens it in the panel) or "something broke" (what, since when, who was told).
3. **An alarm climbs.** The board tells one agent, waits, tells the next, and only then the user. It stops when the fault is gone.

### Who is told, and when

The times count from when the fault is first seen. The first 10 minutes are today's: a fault that short is not an alarm.

| After | With a PM | Without a PM |
| --- | --- | --- |
| 10 minutes | the coordinator gets a message | the coordinator gets a message, and the row is in the panel at once |
| 20 minutes | the PM gets a message | |
| 40 minutes | a row in the panel, and one push | |

- An agent whose thread is gone or can't be reached is skipped at once, so the next one hears it. With nobody left, the user does.
- A fault of the coordinator itself (its long turn, its model) starts at the PM.
- A long turn keeps its own first hour in place of the first 10 minutes; the later steps follow after 10 and 20 minutes more.
- For a stall without a PM, the row comes 10 minutes after the coordinator's message, as today: that message usually ends it.
- Each agent gets one message per fault. A held, paused or snoozed braid raises what it raises today, nothing more.

### What each case of today's lane becomes

| Today in Needs You | Becomes |
| --- | --- |
| A question, plan, action or handover to the user; one the PM forwarded or that came to the user by its time | A question in the panel, as today |
| An agent waits in T3 for an answer or a permission | A row in the panel at once: only the user can give it. Normally the board has made it a question already |
| "Merge PR #N" after an acceptance, with no open request | Without a PM: a merge row at once. With a PM: the PM is told, and the row comes after 60 minutes, as for a handover |
| Failed checks with nobody on them; a stall; a resume that is overdue; a wait that is broken | An alarm that climbs |
| A brief that can't be read | An alarm that climbs; the card keeps its last known lane |
| A long turn | An alarm that climbs. The agent told can say it is fine with `braid long` |
| A usage pause that failed or missed someone | An alarm that climbs; its first message is the one sent today |
| A weekly limit | One row per provider in the panel at once, not one per braid: only the user can move roles. The cards are in Held |
| The PM itself is silent or on a long turn | A row in the panel at once: nobody else can be told |

A coordinator on another model isn't in the lane today, only a line on the card (`coordinatorWarning`, `src/board/model.ts`). A named it as an alarm, so it becomes one: the PM is told, then the user.

## What the user can try after each strand

| Strand | What to try |
| --- | --- |
| 0205/A (Mockups) | Pictures and a page to click, desktop and phone. The work stops here for the user's word |
| 0205/B (An alarm goes first to the agent) | Nothing new to click; the card says who was told and when. It doesn't depend on how the page looks, so it is built while the mockups wait for the user's word |
| 0205/C (What nobody acted on comes to the panel) | The demo board: alarms as rows in the panel, "Leave it", and what the pushes say |
| 0205/D (The lane is gone) | The demo board without the lane, desktop and phone |
| 0205/E (Docs) | Reading only |

All of it reaches `main` together, with the final PR.

## Already decided

By the user: the lane goes, and what A said (above).

Proposed with this plan and settled by its approval (the answer goes in the log):

- **The times** in the table: 10, 20 and 40 minutes, and 60 for a merge.
- **"Leave it"** on an alarm's row takes it out of the panel and the count until that fault ends. A new fault shows again.
- **Stored data.** An alarm is worked out at each read, never written to the public record. `.braid/broke.json` on this computer gets new keys: who was told when, and what was left. Old files stay readable, and nothing is migrated.
- **What goes to the phone.** Fewer pushes: a long turn and a failed pause go to an agent first. New ones: failed checks, a stall, a broken wait or an unreadable brief that nobody acted on, and a merge row. The title says what it is ("0123: Merge PR #45", "0123: Checks failed") instead of "Needs You". Where a push goes and how it is sent stay the same.

Checked facts (`main` at 57dea0c0, and 0135's braid branch at 9cdb55a2; checked again on 2026-12-30 against `main` at 2057d99d, and still right):

- "Merge PR #N" with no request, failed checks and an unreadable brief are only on the card today: not in the panel, no push, and no agent is told. A stall is never pushed.
- The lane's code name is `Waiting`. Lanes are worked out at each read; no brief and no record stores one. It is in the keys of `.braid/notified.json` and of the browser's `braid-lanes`.
- `src/pace/taken.ts` (`onlyTheUser`) and the programme's slots (`runs`, `src/board/programme.ts`) read the lane. A PR that waits only for the user must go on giving its place back.
- The skill files that name the lane: `braid` (limits, workflow) and `braid-pm` (SKILL, plan-format).

Other braids:

- Related to 0135 (Work at the pace of the usage), in `main`: Working is grouped by programme, in one order with positions, and says "N at work, M waiting" (D0135.11). This braid keeps both.
- Related to 0204 (Board clicks are instant and never lost), in `main`: a card already has a line about a click on it (`web/src/CardMark.tsx`: going out, Holding, came back, a note). This braid's two marks are something else: they stand beside that line, never in its place, and carry another name in the code. Answers from the panel go through 0204's outgoing list; this adds nothing to that list.
- Related to 0208 (A slipped tap on the phone can be taken back), 0215 (A phone tap never sends by itself) and 0218 (The phone draws one view), all in `main`: the panel's cards and new buttons keep their rules (`web/src/waits.ts`, `useGuard`).
- Related to 0202 (On the board the question stands above its context) and 0183 (Not active and snoozed questions), both in `main`: the panel's cards and groups this builds on.
- Related to 0209 (braid on the phone as an app), held since 2026-12-29 until the user's word; its approved phone layout isn't in `main`. The border both coordinators agreed on 2026-12-26:
  - This braid decides what counts as waiting for the user, who hears of an alarm first, when it reaches the user and so when a push goes out (`pushesOf`, `src/notify/message.ts`), and where the board shows it.
  - 0209 decides the phone's layout, and how a push reaches the phone, looks and opens.
  - What this adds to the panel that isn't a question has a lasting name, so 0209/B (The board over https) can give it an address.
  - 0209/A, B and C don't wait for this. 0209/D (The app on the phone) is best after it. Until then this only takes the Needs You tab out of today's phone view. If 0209/D comes first, this takes the tab out of the new layout.
- 0206 (an old plan is checked before it starts) keeps the inbox ideas 2026-12-25-rci2 and 2026-12-25-2ycf.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

Two trials until 2027-01-01 (the PM, 2026-12-30):

- **Decide inside the braid.** The coordinator decides, logs it (`Decided:`) and goes on. It asks the PM only when something:
  - touches another braid, a shared file or a shared machine;
  - changes a format or command others use, or goes against a recorded decision;
  - loosens the goal or a Completion box;
  - can't be undone, or concerns security, lost data or anything sent outside;
  - needs something missing (data, a machine, access, an environment);
  - would mean going around a check that refuses;
  - still fails after three fix rounds.

  What only the user can answer (how something should look or behave for them) goes straight to the user, not through the PM.
- **Fewer messages.** The PM gets a message only for: a request; a finding, risk or change that touches another braid, a shared file or a shared machine; a changed plan or next step; the braid done, dropped, stopped or ready for `main`. A merged strand needs none; other news goes into the log. At a strand's start the log names the files other braids may change too. What asks nothing gets no reply.

Until Cursor resets (about 2027-01-03), reviews run on Claude_Everix / claude-sonnet-5-6 / effort medium.

Isolation, for every strand: a test board uses a home of its own, and a `trace.json` of its own that names a copy of the database (a copied `trace.json` still names the real one). Nothing runs against the user's board, and no `braid board service` command.

## Out of scope

- A new phone layout, a new way to send pushes (0209).
- What makes something a fault: the board's rules for failed checks, stalls and long turns stay, except the two false ones named in 0205/B.
- Alarms the board repairs by itself.

## Completion

- [x] The board has no Needs You lane, on a desktop and a phone, and every card is in its real lane
  Proof: 0205/D's lane tests and pictures beside the approved mockups; the PM's live check after the install.
- [x] No case of the table above is lost: each ends as a row in the panel or as a message to an agent
  Proof: 0205/D's test with one item per row of the table; it fails when a case has neither.
- [x] An alarm reaches the user only after the agents had their time, or at once when there is nobody to tell
  Proof: 0205/B's and 0205/C's clock tests; in the live check, the messages and times of the real alarms since the install.
- [x] The header, the phone's tab, the programmes and the panel show the same count
  Proof: 0205/D's test over one set of data; the live check compares them on the real board.
- [x] After the update nothing is pushed or sent a second time, and old state files load
  Proof: tests that start from files written by today's `main`.
- [x] Docs from BRAID.md `docs` and the skills' words are true as a whole
  Proof: 0205/E's list in its report.md.
