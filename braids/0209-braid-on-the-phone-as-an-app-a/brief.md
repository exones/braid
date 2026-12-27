---
id: '0209'
title: "braid on the phone as an app: a notification opens its question"
status: Working
labels: ["kind:goal", "ui"]
dependencies: []
related: ['0208', '0204', '0205', '0096', '0098', '0101']
delivery: epic
---

## Goal

The user opens braid on the phone from an icon, full screen, in a layout made for the phone. When braid needs them, the phone gets braid's own push, and a tap opens exactly the question it is about. The rest of the board is in the app too.

Expected size: about 2,500 lines in 35 files over five strands, tests included, mockups not counted.

## What the user wants

- The user, 2026-12-26: "Also maybe web is fine, especially if we go team dev later...", then "Maybe what I need more is a phone app", "and building android / ios apps is big right?"
- On the PM's "I'd still start with the installable web app": "what I care is questions and push notifications".
- On a questions-only proposal: "I don't mean ONLY questions. I mean why I started to think about an app".
- On "Shall I have the installable web app planned, with mockups first?": "A" (yes, and the engine boundary noted as an idea).

## How it works at the end

1. **https.** `braid board --host tailscale --https` adds an https address on this computer's Tailscale address, with a certificate that Tailscale gets. The board checks who is asking with `tailscale whois`, as today. The http address stays.
2. **Installed.** Chrome's "Install app" puts braid on the phone. When the computer can't be reached, the app says so instead of showing a browser error.
3. **A question has its own address.** It opens that question, whether it is open or already answered.
4. **braid's own push.** The board encrypts it for the phone and gives it to the browser's push service (Google's, on Android). A tap opens the question; a question answered elsewhere takes its notification away.
5. **ntfy stays on beside it** until the user turns it off, on measured numbers.
6. **The phone layout:** questions first, then what is happening, then the whole board, as the user approves it in 0209/A.

## What the user can try after each strand

| Strand | On the phone |
| --- | --- |
| 0209/A (Try it on the phone) | The mockups as an installed app; test pushes that open a made-up question |
| 0209/B (The board over https) | Today's board, installed and full screen, from the braid branch's demo board |
| 0209/C (braid's own pushes) | After an early PR into `main`: the real board and real pushes, beside ntfy |
| 0209/D (The app on the phone) | The new layout |

## Already decided

By the user:

- An installable web app; no native Android or iOS app. Mockups for the user before anything is built.
- The boundary between braid and the engine under it (idea 2026-12-26-tfbo) is not part of this braid.

Proposed with this plan and settled by its approval (the answer goes in the log):

- **The computer's name on a public list.** A trusted certificate writes the computer's full Tailscale name (computer and network name; not the owner, the port or any content) to public certificate logs, for ever [S1, S11]. Access stays inside Tailscale. Here the name is very likely public already: https is on in this Tailscale network and another app on this computer is served over it (measured: `tailscale status`, `tailscale serve status`; inferred: that its certificate was issued). `--https` is off unless asked for, and its first run says this.
- **What Google sees.** Installing sends the app's address, name and icon to Google's packaging service [S7]. A push shows it the time, the size and the sender's address, never the text [S61, S71].
- **The change to D0086.5** (no Board button; grumpy-cactus-095h, C). Its reason was that no board address goes to the ntfy topic. ntfy's pushes stay exactly as they are. Only braid's own encrypted push opens the board, and its text can't be read on the way.
- **Answering from the notification**, only for a question or decision with exactly two options and no stop-case key, with a few seconds to take it back. It works on a locked phone [S80], so whoever holds the phone could answer such a question. Merges, plans, actions and everything else open the app.
- **ntfy is turned off only by the user**, after the trial week (below).

Checked facts the strands build on:

- On `main` at 57dea0c0: `web/` has no manifest and no service worker; no address opens a question (`src/board/route.ts` knows items, programmes, the inbox and metrics); the Tailscale address is plain http.
- **`tailscale cert`, not `tailscale serve`.** Both publish the same name and get the same certificate [S5]. With its own https listener the board still sees the phone's real address and keeps its `whois` check; behind `serve` it would have to trust a header that any program on this computer can forge [S2, S4]. The usual port is also taken here by the other app.
- **The risk is a phone that lies still.** Even an urgent push goes through Android's job queue in Chrome, which waits in deep sleep unless Chrome's battery setting is Unrestricted [S52, S53, S54]. This is read in the source and in field reports [S56, S57], not measured on the user's phone: 0209/A measures it first.
- **ntfy.sh isn't perfect now either:** since November its Google route fails for part of every hour, and free topics are limited to a burst of 10, then 10 an hour, unless the ntfy app uses "instant delivery" [S63].
- **No new package.** `node:crypto` does the encryption and the signature: a researcher's trial module of 21 lines gave the standard's own example byte for byte (measured on Node 26; nothing was sent).
- The taps that land one button too low (0208): no cure is promised.
- iPhone: the same pages, installed on the Home Screen; no phone to test on, so the docs say "not tested". No silent clearing there [S87].
- Sources: [sources.md](sources.md).

Other braids:

- Related to 0208 (A slipped tap on the phone can be taken back), in `main`: an answer, Dismiss or Acknowledge on the phone waits 5 seconds with Take back, and a page hidden meanwhile sends at once (`src/board/tap.ts`, `web/src/waits.ts`). The app keeps that; 0209/C uses the same words and seconds on the notification.
- Related to 0204 (Board clicks are instant and never lost, on `braid/0204-board-clicks-are-instant-and-never-lost`), being built: 0209/B to 0209/D start once it is in `main`, so an answer from a notification goes through its outgoing list. 0209/A shares no code with it.
- Related to 0205 (The board has no Needs You lane, planned, on `braid/0205-no-needs-you-lane`); the border, agreed with its coordinator:
  - 0205 decides what counts as waiting for the user, who hears of an alarm first, when it reaches the user, and so when a push goes out (`pushesOf`), and where the board shows it.
  - This braid decides the phone's layout, and how a push reaches the phone, looks and opens.
  - What 0205 adds to the Questions panel that isn't a question (an alarm) needs a lasting name, so that a push can open it by its address (0209/B).
  - Order (the user, 2026-12-26 at night): 0205 comes before 0209/B to 0209/D, so the new layout starts from a board without that lane. 0209/A goes first, because 0205 waits for 0204. Its mockups already show the board without the lane.
- Related to 0096 (Question groups, Backlog): comes after; it adds its group card to the app's question view.
- Related to 0098 (Board and CLI polish, Backlog): the dark theme and `braid board --url` printing the Tailscale address stay there; 0209/B prints only its own https address.
- Related to 0101 (Versions and updates, on `braid/0101-the-update-story`): the app keeps no old pages, so an updated board is an updated app. The new local file carries a format number, as 0101/A asks.
- Related to 0135 (Work at the pace of the usage), in `main`: it changed the Working and Queued lanes and the limits panel; the mockups and 0209/D start from them.

## The trial week and the early PR

- After 0209/C the braid branch goes into `main` with an early PR (from a branch of its own, so its merge doesn't delete the braid branch), on the PM's go. The user then gets real pushes both ways.
- For about 5 days the board records when each of its own pushes was sent, shown and opened. 0209/D is built meanwhile.
- **Good enough to replace ntfy:** no push lost without a known cause, at least 95% shown within 60 seconds and none later than 5 minutes, a phone lying still included. With fewer than 30 pushes, or none while the phone lay still, the week goes on.
- The coordinator gives the user the numbers and asks: turn ntfy off, keep both, or keep only ntfy. The board can't measure ntfy's own times; a late or missing push is compared with the phone's notification history.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

After 0209/A, ask the PM before starting 0209/B.

Two trials until 2027-01-01 (the PM, 2026-12-27):

- **Decide inside the braid.** Decide, log it (`Decided:`) and go on. Ask the PM only when it touches another braid, a shared file or a shared machine; changes a format or command others use, or goes against a recorded decision; loosens the goal or a Completion box; can't be undone, or concerns security, lost data or anything sent outside; needs something missing (data, a machine, access, an environment); would mean going around a check that refuses; or still fails after three fix rounds. What only the user can answer (how something should look or behave for them) goes straight to the user, not through the PM.
- **Fewer messages.** Message the PM only for a request; a finding, risk or change that touches another braid, a shared file or a shared machine; a changed plan or next step; the braid done, dropped, stopped or ready for `main`. A merged strand needs none; other news goes into the log. At a strand's start the log names the files other braids may change too. What asks nothing gets no answer.

## Out of scope

- A native app, or a store entry.
- The board without Tailscale, or for more people than its owner.
- Talking to an agent inside the app: that opens the thread in T3's own phone app.
- Reading the board while the computer is off.

## Completion

- [ ] braid opens on the user's phone from an icon, full screen, over https, and only its owner gets in
  Proof: the PM's live check on the phone after the install; 0209/B's tests that a peer who isn't the owner, a wrong Host and a wrong Origin get 403 on the https address.
- [ ] A tap on a push opens exactly its question, with the app closed, open and in the background
  Proof: the live check on the phone, all three cases; 0209/C's tests of the address per kind of push.
- [ ] The trial week's numbers are in report.md, and what happens with ntfy follows the user's recorded answer to them
  Proof: the counts from the board's push log (sent, shown, within 60 s, later than 5 minutes, lost) and `braid decisions 0209`.
- [ ] The app shows questions first and the whole board behind them, as approved in 0209/A
  Proof: 0209/D's pictures at 360x804 next to the approved mockups; the live check.
- [ ] Everything on a wide screen, over http and through ntfy works as before
  Proof: the existing suites are green in CI; the live check opens the desktop board and the http address.
- [ ] Docs from BRAID.md `docs` are true as a whole
  Proof: 0209/E's list in its report.md.
