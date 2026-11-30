# 0089/B: the revised mockups (a proposal, waiting for the user's review)

Context: the user found the first mockups "very overloaded with diagrams and too crowded hero" (busy-tiger-llo6) and asked for rows of short text beside zoomed-in pieces of the real board, told as their day with braid. They then added two points: say clearly what braid gives over Claude Code or T3 Code alone, and that it brings discipline. These are the revised mockups, to review before anything is built.

## What changed

- `design/site-mockups/page.html`, top to bottom: header with the theme switch; a calm hero (badge, headline, one line, two buttons); "Already use Claude Code or T3 Code?"; "Discipline, built in."; "A day with braid" in six rows; "Try the early preview" (the preview note, Git, install, requirements); "Your agents, your keys, your machine."; footer.
- `design/site-mockups/crops/`: nine screenshots of `braid board --demo` at phone width. Two rows loop: the question (asked, opened, sent) and the phone (the view, then a push).
- `design/site-mockups/frames.html`: the frames of those loops, the optional day strip and the switch states.
- Renders: `page-desktop-light.png`, `page-desktop-dark.png`, `page-phone-light.png`, `page-phone-dark.png`, `frames.png`.
- Removed: the diagram drawings (`stages.js`), their frame renders, the T3-and-board picture and the use of the two old board pictures. They are at `d90c1319`.

## The day with braid

| Step | The visitor's problem | What the row says | Crop |
| --- | --- | --- | --- |
| You give a goal | "I can't watch five agents." | A programme manager splits the goal, runs a few pieces at once and keeps one plan: done, running, waiting for you. | `plan.png` |
| You go do something else | "Which one is stuck on me?" | What needs you is open; the rest is a number. | `lanes.png` |
| Your phone shows one question | "I only find out when I'm back at my desk." | A push says when something needs you and what waits on it. Footnote: Tailscale and ntfy, yours to set up. | `requests.png` with a push |
| You tap an answer | "Questions get lost in chats." | Each is a card with context, choices and often a recommended one; the asking agent goes on. | `question-1` to `3` |
| Meanwhile | "A usage limit stopped everything while I was out." | braid has the agents save and pause near the limit, and restarts them after the reset. The "hold" line sits here. | `limit-card.png` |
| You come back to a pull request | "Did anyone check this code?" | After the project's checks; medium and large changes get an independent review. The merge copy sits here. | `review.png` |

## The main animation: proposal

**Leave it out.** The six rows already tell goal, wait, question, answer and pull request in order, and two of them move; a diagram above them would say it twice and bring back what felt overloaded. The alternative, one slim strip of four steps ("You give a goal", "It becomes pieces", "One question", "You tap, it goes on"), is drawn in `frames.html` for the user to compare. If the answer is to leave it out, GSAP only drives the two loops and the weight of a vendored library (about 73 KB) is worth a second look in 0089/C.

## Copy

New or changed since the first mockups (the headline, the badge, the preview note, the Git line, the install block, the merge copy, "Not …" and the footer are as before):

- **Hero line:** "Give it a goal. Agents do the work and ask you only what matters." Buttons: "View on GitHub", "See a day with braid". The old sub-headline, "For developers who already run AI coding agents." and the large symbol are gone from the top.
- **Comparison:** "Already use Claude Code or T3 Code?" / "Keep them. braid runs on top of them, not instead: Claude Code or another agent writes the code, T3 Code runs the agents, and braid makes them work as a team and tells you when you are needed." Five lines, on your own and with braid, and "braid needs T3 Code to run its agents."
- **Discipline:** "Discipline, built in." / "Your agents work like a well-run team." / "The same steps every time, from goal to pull request: a written brief, a branch of its own, the project's checks, a pull request, and an independent review of it for medium and large changes. What gets decided, by whom and why, is written down in Git."
- Other wordings for the user to pick from: "Guardrails for AI development.", "Structure without the overhead.", "A steady way of working: the same rhythm every time, from goal to PR."
- **A day with braid:** the rows above.
- **Gone:** the skeleton's "One agent is easy. Five need a system." cards, "From a goal to a pull request." with its four animations, "T3 Code runs the agents. braid runs the organisation." and "What needs you comes first."

Two places are narrower than the request, to stay true: a small change gets no independent review (the coordinator checks it), and T3 Code has its own resume after a usage limit, so braid is credited with pausing before the limit.

## The crops

- All from the demo board, one sample project, never a real board.
- Added to what the board shows: "(recommended)" on one option (the sample text has none), and the push notification, drawn with the board's push title and text.
- **Retake after 0086** (Board lanes collapse, Held lane, Hold all): `lanes.png`, `review.png` and `limit-card.png`; check `requests.png`.
- The board has no dark theme, so the crops stay light in the dark page.

## Validation

- Headless Chrome, 1280 and 390 px, light and dark: no broken image, script error, request other than local files, horizontal scroll or text spilling out of a box.
- The loops advance; a theme choice survives a reload; without script the switch is hidden and every frame shows.
- Gate: `npm run verify` on Windows passed: 993 tests, 992 passed, 1 skipped, none failed (about 25 minutes). The two earlier runs each had one flaky test (`reviews.test.ts`, then `requests.test.ts`); neither failed this time.

## Docs

None affected: nothing under `docs` in `BRAID.md` describes the website.

## Open

- The user's review; the main animation; the discipline wording.
- Completion boxes: "the whole page … with the approved copy" waits for the user, since the copy is largely new. "Each of the four animations has its key frames" no longer fits the verdict and stays unticked. The directions box was met at `b809e4ff`.

For later items:

- 0089's Completion box on four animated sequences, and 0089/C's brief (animations, board pictures, weight budget), need rewriting to the approved mockups.
- 0089/C: the crops are 555 KB of PNG against the skeleton's 300 KB for pictures; compress them (WebP) or crop tighter.
- 0089/C: a script that retakes the crops from the demo board would make the retake after 0086 cheap.

Needs the user: `scope: the user's verdict replaced the four animations with a checkerboard, so the braid's Completion box and 0089/C's brief no longer match; they need changing once the user approves these mockups and decides on the main animation.`
