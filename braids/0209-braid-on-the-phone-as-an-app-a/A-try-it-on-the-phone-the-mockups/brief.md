---
id: '0209/A'
title: "Try it on the phone: the mockups installed as an app, with real test pushes"
status: Planned
labels: ["kind:spike", "tier:L", "ui", "experiment", "ask:security", "ask:outward"]
dependencies: []
order: 10
---

## Goal

Two questions, answered on the user's own phone before anything is built: does the app look and work the way the user wants, and does a real push reach the phone, also when it lies still, and open its question? The answers decide whether and how 0209/B to 0209/D are built. Time box: one working day, plus one night of the phone lying still.

The mockups are the trial: a small page with made-up data, served over https inside Tailscale, installed as an app, with test pushes that open its made-up question. It is a throwaway; nothing of it goes into `src/` or `web/`.

Expected size: about 900 lines in 4 files, all in this item's folder (mockup page, service worker, trial server, notes).

## Start here

- The braid's brief, "How it works at the end" and "Already decided"; `../sources.md`.
- `docs/board.md`, "On the phone", "The Questions panel", "Answer from the board"; `web/src/Questions.tsx`, `web/src/App.tsx` (`usePhoneView`, `PhoneProgrammes`, the lane tabs), `web/src/index.css`: today's phone view and its style.
- `docs/board.md`, "On a phone: taking a tap back", and `src/board/tap.ts`: Take back as it is in `main` since 0208 (A slipped tap on the phone can be taken back), and what is known about taps that land too low.
- `src/board/tailnet.ts`: `readTailnet`, `whoisGate`, to reuse in the trial server.
- `src/notify/message.ts`: what a push says today.

## Change

In this item's folder only: `mockups/` (the page, and pictures at 360x804) and `run/` (the trial server and the numbers).

**1. The mockups**, on made-up data, with variants where there is a real choice:

- the start: one question at a time with large buttons and Take back (the PM's proposal), against today's list of questions;
- a question with a long context; with two options, with four, with a typed answer; a merge with its confirmation; one already answered elsewhere; none waiting;
- "What's happening": running, waiting, done today, in one short view;
- the whole board: lanes (without Needs You, which 0205, The board has no Needs You lane, removes before 0209/B starts; its brief on `braid/0205-no-needs-you-lane` says what the Questions panel then holds), programmes, details, inbox, and the way there and back;
- talking to the PM: a button that opens the thread in T3's phone app;
- the notification itself, locked and unlocked: a question with its two answer buttons, the seconds to take it back, "Not sent: tap to open"; a merge; several waiting; answered elsewhere;
- first use: turning on notifications and setting Chrome to Unrestricted, in the fewest steps; no connection to the computer.

**2. The trial.** The server listens on this computer's Tailscale address only, on a free port, checks the owner with `whoisGate` and holds nothing but made-up data. The certificate comes from `tailscale cert` and stays outside the repository, as do the keys and the phone's subscription.

- First **the phone lying still**: 5 urgent test pushes, at least 20 minutes apart, while the phone lies unplugged with the screen off and Chrome's battery setting as it is; then 5 with Unrestricted. The page notes when each was shown and sends that later. The same text goes through ntfy at the same moment, to a new test topic.
- Then **one night**: 6 pairs, silent.
- Once each: installed as a real app or with browser bars (the address has a port, [S8]); a tap opens the exact question with the app closed, open and in the background; a button on the locked phone; the same with Tailscale off; a notification taken away with no new one in its place; "Open thread" from the page, and from the notification.
- Recorded per push: number, sent, the push service's answer, shown, opened. No names, addresses, keys or subscription in the repository.

**3. The order, with two stops.**

1. Everything that needs no phone: the mockups with their pictures, the trial server, its push and its tests against a fake push service and a fake `whois`, and the numbered phone steps. Ask for the certificate only when the server is ready to use it.
2. **First stop:** report the mockups, a proposal for each open choice, and the phone steps. Nothing is asked of the phone or the user before that.
3. After the coordinator's word: the trial with the user, then the night.
4. **Second stop:** the numbers and what they mean. Each round of the user's comments goes in the log. After the approval, the result is written as `design.md` in this folder, for 0209/B to 0209/D.

## What the user does

Install the page, allow notifications, set Chrome's battery to Unrestricted when asked, leave the phone still for two stretches and one night, then look at the mockups. The worker writes these as numbered steps, each with what the user should see.

## Already decided

- Everything for the user goes through the coordinator.
- The public certificate is approved (tidy-kettle-l6v2). No Tailscale setting is changed, and no `tailscale serve`: another app uses it.
- **Isolation.** Nothing runs against the user's board, and no `braid board service` command. A test board, if one is needed for a picture, is `braid board --demo` or uses its own home, with a `trace.json` of its own that names a copy (a copied one still names the real database). The trial server uses a free port that no board uses.
- The push is written with `node:crypto` and checked against the standard's example (RFC 8291, section 5) [S71]. No package is added.
- Pushes go only to the push service named in the phone's own subscription, and only if it is a known one (Google's, Mozilla's, Apple's).
- A push that wasn't shown counts as lost only after the phone was used again for 10 minutes.
- If no certificate can be had, or Chrome shows browser bars for an address with a port, that is a result: report it with the ways on (another port, `tailscale serve`) and stop.

## Out of scope

- Any change in `src/`, `web/` or the installed board; the user's real ntfy topic; real questions.
- A verdict on ntfy: only the trial week (the braid's brief) gives that.
- Changing Tailscale's settings: if one is needed, ask.

## Plan

Until the first stop, all in this folder:

1. `mockups/index.html` and `mockups/sw.js`: one page that is both the mockups and the trial app, on made-up data, each open choice as a switch (A or B), a Trial page that sends test pushes and starts the stretches, and the notifications drawn as pictures.
2. `run/push.mjs` (the encryption and the signature, `node:crypto` only), `run/server.mjs` (https on the Tailscale address, `whoisGate` from the built `src/board/tailnet.ts`, the schedule, the log, the table), `run/test.mjs` (the standard's example, a fake push service, a fake `whois`) and `run/shoot.mjs` (the pictures at 360x804, and the service worker driven in a local Chrome).
3. The certificate is asked for once, when the tests pass, and one https request from this computer checks it. Then the server is stopped.
4. `run/steps.md`: the numbered phone steps. A draft PR and the first report.

After the coordinator's word: the trial, the night, the numbers, `design.md`.

## Completion

- [ ] `design.md` shows every screen of Change 1 at 360x804 as the user's recorded answers settled it, with no choice left open
  Proof: each choice in `design.md` names its answer in `braid decisions 0209/A`.
- [ ] It is measured whether urgent pushes reach the user's phone in time while it lies still, with Chrome's battery setting as it is and with Unrestricted
  Proof: a full design:
  - Question: does the push arrive without the user touching the phone?
  - Held equal: the same phone, network, text and urgency; unplugged, screen off for at least 20 minutes before each push. A readiness table comes before each stretch.
  - Measured: shown minus sent, with the difference between the two clocks noted at the start and the end; 5 pushes per setting and 6 at night, each time listed, not only a mean.
  - Deciding: with Unrestricted, all within 5 minutes and at least 10 of 11 within 60 seconds: go on. Late or lost with Unrestricted too: back to the user before 0209/B. Anything else is "can't decide", and says what more is needed.
  - Known bad case: a push sent while the phone is in flight mode must be recorded as late.
- [ ] Each "once each" case has a result from the real phone
  Proof: a table in report.md, case by case: what was done, what was seen.
- [ ] The trial server let in nobody but the owner and left nothing behind
  Proof: a request with a wrong Host, and one from a peer a fake `whois` calls somebody else, get 403; report.md lists what was removed at the end (server, certificate file, keys, test topic).
- [x] No name of this computer, its network or its user is in the PR
  Proof: a search of the diff for them, reported without the values.
- [x] `sources.md` in the item folder lists what the worker read beyond the braid's own, and report.md cites source ids
  Proof: both in the PR.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section.
- [ ] report.md written: what was tried, the answers, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
