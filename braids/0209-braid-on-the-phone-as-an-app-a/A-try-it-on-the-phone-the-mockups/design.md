# braid on the phone: the approved design

For 0209/B (the board over https), 0209/C (braid's own pushes) and 0209/D (the app on the phone). Where a strand's brief says something else, this file wins.

**Approved** by the user on 2026-12-27: "A. Yes, as proposed" (warm-garden-x7xo in `braid decisions 0209/A`), after the first request (lucky-planet-kbdk) was asked again more clearly. That one answer settles all eight choices, each as A, and the screens with one version.

**Not settled yet:** what only the phone can show. Those points are marked **[trial]** and listed at the end. Nothing here says yet whether pushes arrive in time.

## What holds everywhere

- **The phone gets a new layout; the computer keeps its own.** The border is today's 768 px.
- The whole board and every action the phone has today stay.
- Buttons are at least 44 px high, the main ones 56 px. Nothing is wider than 360 px.
- The lowest thing on a screen is never an answer: below the answers comes the bar, so a tap that lands too low sends nothing. While an answer waits, the whole screen takes it back.
- The Needs You lane doesn't exist (0205, The board has no Needs You lane).

## The eight choices

| Choice | Approved | Picture |
| --- | --- | --- |
| 1. The start | One question at a time; the list behind "All" | [start](mockups/pictures/01-start-a-one-at-a-time.png), [the list](mockups/pictures/01-start-b-list.png) |
| 2. Where the answers are | Always at the bottom; the text scrolls above them | [long question](mockups/pictures/03-long-a-answers-at-the-bottom.png) |
| 3. The way around | Three buttons at the bottom: For you, Happening, Board | [the bar](mockups/pictures/12-happening-a-by-state.png) |
| 4. What's happening | By state: running, waiting, done today | [happening](mockups/pictures/12-happening-a-by-state.png) |
| 5. The whole board | Lanes as tabs | [board](mockups/pictures/13-board-a-lane-tabs.png) |
| 6. The push's buttons | The answer in short, after its letter | [push](mockups/pictures/20-push-locked-a-words.png) |
| 7. Several waiting | One push each; merges stay together in one | [several](mockups/pictures/26-push-several-a-each.png) |
| 8. Name and icon | "braid", the dark icon | [icon, left](mockups/pictures/28-icon-a-dark-b-light.png) |

The other pictures whose name has a `b` in it are the ways not taken.

## The screens

### For you

- **The start** shows the first question: "1 of 5", All, Next ›, 🧭 PM. Under it the item, its kind, what it stops and its age, then the question, then its context, then "Answer in your own words". The answers are at the bottom.
- **Next ›** goes to the next question and answers nothing. **All** opens the list; a tap there opens the question.
- **[Four answers](mockups/pictures/04-four-answers.png)** take at most about half of the screen; longer ones scroll in their own part.
- **[A typed answer](mockups/pictures/05-typed-answer.png):** a text box and Send at the bottom.
- **[Take back](mockups/pictures/02-take-back.png):** a tapped answer fills the screen with what will be sent, the seconds left and Take back. After 5 seconds it goes out, a line says so, and the next question comes. As in 0208 (A slipped tap on the phone can be taken back), hiding the page sends it at once.
- **[A merge](mockups/pictures/06-merge.png)** has "Merge…" and "Not now". "Merge…" opens [a confirmation](mockups/pictures/07-merge-confirm.png) with "Not now" above "Merge it", so a second tap in the same place, or one button too low, doesn't merge.
- **[An alarm](mockups/pictures/10-alarm.png)** has the thread that can act on it, and "Leave it" (0205).
- **[Answered elsewhere](mockups/pictures/08-answered-elsewhere.png):** the question stays readable; a green box says by whom, when and with what. No answers are offered.
- **[Nothing waits](mockups/pictures/09-none-waiting.png):** says so, and leads to What's happening.

### Happening

Running with who works on it and for how long, waiting with why, done today with the time, and one line with the usage left. A tap opens the braid.

### Board

- Three buttons on top: Programmes, Inbox with its count, Metrics. Below them five lanes as tabs with counts, Working first.
- A card has its number, title, progress, who works on it, and one of two marks: "waits for you", which opens the question, or "something broke", which opens the alarm.
- **[Details](mockups/pictures/14-details.png), [programmes](mockups/pictures/15-programmes.png), [inbox](mockups/pictures/16-inbox.png)** fill the screen; "‹ Board" and Android's Back lead back. Each is at most two taps from the bar. Metrics is today's page.

### Talking to the PM

🧭 PM on a question, "Talk to the PM" on a programme and "Thread" on a braid open the thread in T3's own app **at once**. The [page in between](mockups/pictures/17-talk-to-the-pm.png) is only in the mockup.

### First use and no connection

- **[Set up this phone](mockups/pictures/18-first-use.png):** install, allow notifications, set Chrome to Unrestricted, then a test push. **[trial]** Whether the third step is needed.
- **[No connection](mockups/pictures/19-no-connection.png):** "Can't reach your computer", with Try again, after 8 seconds at most. It shows no board data.

## The pushes

The pictures are drawings; Android decides the look **[trial]**.

| Push | Says | Buttons | A tap |
| --- | --- | --- | --- |
| [A question with two answers](mockups/pictures/21-push-unlocked.png) | the question; its item; both answers in full | both answers in short, "A · …" and "B · …" | opens the question |
| Any other question | the question; its item; how many answers | Open | opens the question |
| [A merge](mockups/pictures/25-push-merge.png) | "Merge PR #212?"; its item; the checks | Open | opens the merge; several open the list |
| [After an answer on it](mockups/pictures/22-push-sending.png) | "Sending: B · …", in 5 seconds | Take back | takes it back and opens the question |
| [Sent](mockups/pictures/23-push-answered.png) | "Answered: B · …", only after the board's reply, silent | none | opens the question |
| [No reply in 8 seconds](mockups/pictures/24-push-not-sent.png) | "Not sent: tap to open" | none | opens the question as the board has it |
| [Answered elsewhere](mockups/pictures/27-push-answered-elsewhere.png) | "Answered on the computer", silent, in place of the question | none | opens the question |

- Answer buttons only for a question or decision with exactly two options and no stop-case key (the braid's brief).
- Pushes are handled one after the other, and the list of notifications isn't asked for right after showing one (both found in the local Chrome; see [the report](report.md)).

## Today's phone actions that aren't drawn

The user was told that all of them stay. No picture shows where they go. This is a proposal for 0209/D, whose pictures should show them:

| Today | Proposed place |
| --- | --- |
| Acknowledge, Dismiss (on every question) | An FYI has Acknowledge at the bottom. Dismiss is under the question's text, beside "Answer in your own words". Both can be taken back for 5 seconds |
| Snooze a question or a programme | "⏰ Snooze…" beside Dismiss, with today's sheet; on the programme's card |
| Not active, Snoozed, Decided | Folded at the end of "All" |
| Group by and the filters | On "All" |
| Start, Hold, Go, and moving a card (queue, order, backlog, drop, promote) | On the card and in its details, as today |
| Hold all, Go all, Refresh, the project choice | At the top of Board; the banner of a running Hold all on all three screens |
| The limits, the pace and the T3 sign-in | A tap on the usage line in Happening opens today's panel |
| A failed read, an answer that wasn't delivered | A line above the bar on every screen, as today at the bottom of the window |

## What the phone trial can still change

- **How pushes look and behave:** how Android cuts the short answers, whether the buttons show without unfolding, whether they work on the locked phone, how several are grouped.
- **The 5 seconds** on a notification: enough or not, and whether the answer is still sent when Android stops the app meanwhile.
- **The app's bars:** full screen, or with browser bars because the address has a port; room for Android's own bars.
- **A push taken away** with nothing in its place: whether Chrome puts its own there. Until then "Answered elsewhere" replaces it.
- **Opening a thread from a notification:** directly, by a page, or not at all. Until then no push has a thread button.
- **Whether pushes arrive in time** while the phone lies still, and with which battery setting. This decides whether 0209/C is built as planned.
- **Anything the user says** after trying the app on the phone. It goes in the log and is changed here.
