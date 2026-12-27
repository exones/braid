# 0209/A: the look approved, before the trial

The look is approved; the trial server and the phone steps are ready. The trial hasn't started, so whether pushes reach the phone in time is not known. This report is rewritten after the trial.

## What there is

- **The mockups**: [one page](mockups/index.html) on made-up data that is also the trial app, and [33 pictures](mockups/pictures/) at 360x804, and one of the icons.
- **The trial server**: [server.mjs](run/server.mjs), [push.mjs](run/push.mjs), [the service worker](mockups/sw.js), [its tests](run/test.mjs).
- **The phone steps**: [steps.md](run/steps.md), about 50 minutes of the user's time, 4 hours and a night of the phone lying still.

## The look: approved

The user approved it on 2026-12-27, "A. Yes, as proposed": all eight choices as proposed, and the screens with one version. [design.md](design.md) has them, what the phone trial can still change, and a proposal for the phone actions of today that no picture shows.

## How the numbers will be taken

- **When the pushes go:** 20, 45, 70, 95 and 120 minutes after a stretch starts, and 90 to 390 minutes at night. By the code's defaults deep sleep begins about 65 minutes after the last use [S101], on the newest Android within minutes [S102]. So at least three of each five should meet a phone in deep sleep.
- **They are silent and Do Not Disturb is on,** so one push doesn't wake the phone for the next.
- **Readiness, noted by the page at the start of each stretch and at each opening:** charge, plugged in or not, Android and Chrome versions, the difference of the two clocks. The battery setting is told by the user.
- **A limit of the design:** ntfy's push goes out at the same moment, as the brief asks, and may wake the phone a little for Chrome's. If every push arrives in time, one more night without ntfy would exclude that.

## Found on the way, for the later strands

- Several pushes can arrive at once after a sleep, and "take it away" then overtook the push it was meant for (seen in the local Chrome). The service worker now handles them one after the other; 0209/C needs the same.
- Chrome's list of notifications can lose one that is asked for while it is still being put up (seen in the local Chrome). 0209/C should not ask for the list right after showing.
- A service worker that Android stops during the 5 seconds never sends the answer, and the notification would stay on "Sending". The trial shows whether that happens.

## Still to come

The trial and the night, the table of the "once each" cases, what was removed at the end, and what the trial changes in `design.md`.

Docs: none affected. Nothing outside this folder changed, and no doc of `docs` in BRAID.md describes the trial.

For later items: the three findings above, for 0209/C (braid's own pushes, beside ntfy).

Needs the user: the phone steps.

## Impact

no impact outside its own code

## Verified

- The encryption gives the standard's example byte for byte, and the signature is valid and for the push service only: `node --test run/test.mjs`, 8 of 8 passed.
- Nobody but the owner gets in: the same run; a wrong Host, a peer the fake `whois` calls somebody else, and a wrong Origin get 403.
- A push is shown, opens its own question, is answered after 5 seconds, can be taken back, is cleared, and says "Not sent" without the computer: the same run, in a local Chrome that got the server's own encrypted pushes, decrypted by the test. That part passed 12 times in a row after its last change.
- The trial works over https on the Tailscale address: log, `Measured:` of 2026-12-27.
- Every button of the pictures is at least 44 px high and no page is wider than 360 px: `run/shoot.mjs` prints any that isn't, and printed none.
- The gate: `braid gate` (`npm run typecheck`) passed; the numbers are in the PR.
- No name, address or key is in the PR: the diff was searched for the computer's, the network's and the user's names, the Tailscale addresses and private keys; no hits.

## Assumed or not checked

- assumed: everything on the phone: that it installs without browser bars, that Google's push service accepts these pushes, that they arrive, how they look and what their buttons do on a locked screen.
- assumed: the app opened by a tap with no window open, and `Open thread` from a notification; a local Chrome without a screen can't show either.
- inferred: ntfy sends priority 4 as urgent to Google, from how its docs describe it [S103].
- inferred: no new certificate was issued: the one Tailscale gave is dated a week before this item.
