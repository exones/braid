---
id: '0209/C'
title: "braid's own pushes, beside ntfy: a tap opens the question"
status: Planned
labels: ["kind:story", "tier:L", "ask:security", "ask:data", "ask:outward"]
dependencies: ['0209/B']
order: 30
---

## Goal

The phone gets braid's own encrypted push for everything ntfy pushes today, and a tap opens exactly the question it is about. ntfy goes on beside it. The board records how long each push took, so the user can decide about ntfy on numbers.

Expected size: about 600 lines in 12 files, and as many of tests.

## Start here

- 0209/A's `design.md` (how a notification looks, what its buttons do) and its trial push in `run/`.
- `src/notify/`: `message.ts` (`pushesOf`, `forUser`: what is pushed and when), `notifier.ts` (sent keys in `.braid/notified.json`, retries, clears), `sender.ts`, `config.ts`; `src/commands/notify.ts`.
- The other places that send: the limit pushes (`src/board/steer.ts`), the T3 sign-in push (`src/commands/board.ts`), `braid notify send` and `test`.
- The `answer` action as 0204 (Board clicks are instant and never lost) leaves it in `main`, with its outgoing list.
- `docs/board.md`, "Notifications"; D0086.5 in `docs/decisions.md`; `../sources.md`.

## Change

- **One rule, two ways out.** What is pushed, and when, stays `pushesOf`. A push goes to ntfy, to the phone's own subscription, or to both. Each way has its own sent keys and retries: one that fails never repeats the other, and turning the second way on sends nothing old.
- **Turning it on** in the app: a button asks for the permission and registers this phone. The app checks its registration at each open and renews it. `braid notify` shows each phone and when it last showed a push, and turns each way on or off.
- **What is stored**, on this computer only, in `~/.braid/push.json`, readable by the user alone, as the board's address file is: a signing key made here, each phone's subscription, a format number. Never in the repository, a record branch or a log.
- **The push** is written with `node:crypto`, urgent where ntfy's priority is high, padded so that its size says little, and expires when it is no use any more. It holds the title, the text, the question's address without the computer's name, and up to two buttons. Only known push services are accepted as a destination, and no redirect is followed. 404 and 410 remove the phone, and the board says so.
- **A tap** opens the question (0209/B's address) in the installed app: in its open window, else a new one. Several merges open the list; a stall, a long turn and Done open their card.
- **Buttons.** A question or decision with exactly two options and no stop-case key has its two answers, if the user approved that. Everything else has Open, and the thread where 0209/A found that it works. An answer from a notification waits 0208's seconds with Take back, then goes through the board's `answer` action like any other; only the board's reply turns the notification into "Answered". With no reply in 8 seconds it says "Not sent: tap to open"; the page then shows the question as the board has it.
- **Gone when answered:** a question closed elsewhere loses its notification; the last one on the phone is replaced by a silent "Answered", because Chrome allows only a few invisible pushes a day [S78].
- **The push log**, on this computer: per push its number, kind, when sent, the service's answer, shown, opened. No text and no title. The phone reports "shown" at once, or later when it couldn't reach the board. `braid notify log` prints the counts the trial week needs.
- Shared: `Push` and the notifier, used by the board, the limit pushes and `braid notify`.

## Already decided

- The braid's brief, "Already decided"; the user's answer about the buttons is in its log.
- ntfy's pushes don't change by a character: still no board address and no Board button there.
- "Hard to undo" is read from the request, its kind (merge, plan, action) and its stop-case key. The board doesn't guess from the text.
- The contact that the push standard allows [S73] is the project's public page, not a person.

## Out of scope

- Turning ntfy off; new reasons to push; a push without a running board; typing an answer in the notification.

## Completion

- [ ] Every push ntfy gets also reaches a registered phone, once, and a failure of either way leaves the other alone
  Proof: tests with a fake ntfy and a fake push service: both work; one fails and comes back; the board restarts between; the second way is turned on with old questions open.
- [ ] The encryption is the standard's
  Proof: the example of RFC 8291, section 5, byte for byte, and the signature verified, on CI's Node; a changed byte fails.
- [ ] A tap opens exactly its question
  Proof: tests of the address per kind of push, and of the worker's choice between the open window and a new one; one real push from the demo board to a browser on a computer, in report.md. The phone is the PM's live check.
- [ ] An answer from a notification is recorded once, or the notification says it was not sent
  Proof: tests of the worker with a fake clock: answered, taken back, no reply, a late reply, answered elsewhere meanwhile, tapped twice; a merge, a plan and a question with a stop-case key have no answer buttons.
- [ ] Nothing secret leaves this computer or shows in a log, and only known push services are called
  Proof: tests of the file's rights on Windows and Linux, of the log lines, and of a subscription that names another host, an address inside the network, or a host that redirects.
- [ ] The push log gives the trial week's numbers
  Proof: a test from made-up pushes to the printed counts: on time, late, lost, shown while the board was away.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, the change to D0086.5 recorded, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; CI runs the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Failure modes

Each has a regression test.

- The phone is replaced or braid is uninstalled: its registration ends at a later push, and after a month without contact the push service may accept pushes and drop them [S62]. The board says "no push shown on <phone> since <date>".
- `~/.braid/push.json` is lost or unreadable: it isn't overwritten, ntfy goes on, and the phone must turn notifications on again.
- Tailscale is off on the phone: the push still comes; a tap shows "Can't reach your computer", and an answer button "Not sent".
- `.braid/notified.json` from before this change loads as ntfy's sent keys: no push is repeated.
