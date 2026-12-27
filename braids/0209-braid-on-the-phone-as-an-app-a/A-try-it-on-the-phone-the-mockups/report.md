# 0209/A: first stop

The mockups, the trial server and the phone steps are ready. Nothing was asked of the phone yet, so neither question of this item is answered. This report is rewritten after the trial.

## What there is

- **The mockups**: [one page](mockups/index.html) on made-up data that is also the trial app, and [33 pictures](mockups/pictures/) at 360x804, and one of the icons.
- **The trial server**: [server.mjs](run/server.mjs), [push.mjs](run/push.mjs), [the service worker](mockups/sw.js), [its tests](run/test.mjs).
- **The phone steps**: [steps.md](run/steps.md), about 1 hour of the user's time, 4 hours and a night of the phone lying still.

## The open choices

A is the proposal each time.

| Choice | A | B | Why A |
| --- | --- | --- | --- |
| 1. The start | [one question at a time](mockups/pictures/01-start-a-one-at-a-time.png) | [the list, as today](mockups/pictures/01-start-b-list.png) | What needs the user can be answered without a tap to find it; the list is one tap away ("All") |
| 2. Where the answers are | [always at the bottom](mockups/pictures/03-long-a-answers-at-the-bottom.png) | [under the question](mockups/pictures/03-long-b-answers-under-the-question.png) | In reach of the thumb, they don't move while reading, and a tap that lands too low on the last answer hits the bar, not another answer |
| 3. The way around | [three buttons at the bottom](mockups/pictures/12-happening-a-by-state.png) | [a switch at the top](mockups/pictures/11-way-b-switch-at-the-top.png) | In reach, and the number of questions shows on every screen |
| 4. What's happening | [by state](mockups/pictures/12-happening-a-by-state.png) | [by programme](mockups/pictures/12-happening-b-by-programme.png) | Running, waiting and done are seen at one glance; programmes have their own page |
| 5. The whole board | [lanes as tabs](mockups/pictures/13-board-a-lane-tabs.png) | [folded lanes on one page](mockups/pictures/13-board-b-folded-lanes.png) | As today, with room for the progress bars; five lanes fit without Needs You |
| 6. The push's buttons | [the answer in short](mockups/pictures/20-push-locked-a-words.png) | [only the letters](mockups/pictures/20-push-locked-b-letters.png) | Says what will be sent; the full answers stand above |
| 7. Several waiting | [one push each](mockups/pictures/26-push-several-a-each.png) | [one push for all](mockups/pictures/26-push-several-b-one.png) | A tap opens exactly its question; merges stay one push together, as ntfy has them today |
| 8. The icon, name "braid" | [dark or light](mockups/pictures/28-icon-a-dark-b-light.png) | the same picture | The board's own icon |

Screens with one version only: [take back](mockups/pictures/02-take-back.png), [four answers](mockups/pictures/04-four-answers.png), [a typed answer](mockups/pictures/05-typed-answer.png), [a merge](mockups/pictures/06-merge.png) and [its confirmation](mockups/pictures/07-merge-confirm.png), [answered elsewhere](mockups/pictures/08-answered-elsewhere.png), [none waiting](mockups/pictures/09-none-waiting.png), [an alarm](mockups/pictures/10-alarm.png), [details](mockups/pictures/14-details.png), [programmes](mockups/pictures/15-programmes.png), [inbox](mockups/pictures/16-inbox.png), [talking to the PM](mockups/pictures/17-talk-to-the-pm.png), [first use](mockups/pictures/18-first-use.png), [no connection](mockups/pictures/19-no-connection.png), and the pushes [unlocked](mockups/pictures/21-push-unlocked.png), [sending](mockups/pictures/22-push-sending.png), [answered](mockups/pictures/23-push-answered.png), [not sent](mockups/pictures/24-push-not-sent.png), [a merge](mockups/pictures/25-push-merge.png), [answered elsewhere](mockups/pictures/27-push-answered-elsewhere.png). The pushes are drawings: Android decides how they really look.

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

The trial and the night, the table of the "once each" cases, what was removed at the end, and `design.md`.

Docs: none affected. Nothing outside this folder changed, and no doc of `docs` in BRAID.md describes the trial.

For later items: the three findings above, for 0209/C (braid's own pushes, beside ntfy).

Needs the user: the eight choices, and the phone steps.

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
