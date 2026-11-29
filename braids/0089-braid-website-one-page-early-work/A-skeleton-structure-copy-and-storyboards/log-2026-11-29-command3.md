## 2026-11-29 15:40Z

Decided: the copy narrows "stopping everything at once" to the programme manager's hold, because main has no button that holds every project (Hold all is 0086, not merged); put to the user as a question.
Proposed to the user, not decided: about 25 lines of inline script to start and replay the scenes, against "HTML, CSS and SVG" in the braid.

## 2026-11-29 17:07Z

User's verdict on the logline (fresh-window-avlh), through the coordinator: "B's direction, softened: keep 'your own dev team', and make the second half about attention (it needs you only when it really needs you); drop 'not your full-time job', too aggressive for an open-source product. Draft 2-3 wordings in that spirit." Done: L1 to L5 replaced by N1 to N3 (N1 recommended, and used as the page's headline). Still with the user: the inline script, the "stop everything" wording, the skeleton as a whole.

## 2026-11-29 17:08Z

User's second verdict, on the stop-everything card (early-violin-aacp), through the coordinator: "Neither: stopping everything is not one of the main problems braid solves for the user. Drop the card from the main list (a line further down at most)." Done: the card and its footnote are gone (four cards remain), one line about "hold" sits under the board pictures, and the question about the card's wording is removed. Still with the user: the inline script, the skeleton as a whole.

## 2026-11-29 17:12Z

User's verdict on the skeleton (hungry-lemon-6g0q), "B: change these, then show the skeleton again", in their words:
1. Sub-headline: the attention board. Requests from agents pop up only when they really need you; that is one of braid's main features.
2. Near the top: everything lives in Git, no database.
3. What it solves must make the programme manager clear: it runs several work streams at once.
4. One main animation (10-15 s), the hierarchy as a living schema: the user gives a goal; the PM breaks it into braids (programme items); braids break into strands; workers and reviewers execute, review and post questions; questions pop up on the board; the user answers on the board; the work goes on. It merges scenes 3 and 4, with the PM added. The other scenes can stay, since together they cover this well.
5. A new screen: T3 on the left (threads working with the providers), the braid board on the right (the software development organisation and orchestration layer), and the connection between them.
6. Stopping everything is not a main problem it solves (already sent).
7. The logline: see fresh-window-avlh (already sent).
8. Animation technology: the user asked for options separately (tidy-button-zz4w); wait for that answer before the mockups.
Done: 1 to 7 applied to skeleton.md. The five sequences are now one main animation and three scenes, so the "five storyboards" Completion box is unticked.

## 2026-11-29 17:28Z

Two more verdicts of the user, through the coordinator.
- brave-basket-kn1s (the script question), in the user's words: "I would see them replay on auto". So the scenes and the main schema replay by themselves (a loop with a short pause between runs), not once with a Replay button.
- tidy-button-zz4w (animation technology): "B: GSAP, one local file, no build". GSAP as one local script file under site/, vendored with its licence notice, loaded from nothing outside; no build step; GSAP timelines for the main schema and the scenes, ScrollTrigger if useful; reduced motion still shows still frames; the page stays whole without script. GSAP's licence is its own, not MIT.
Done: both applied to skeleton.md; the build note is rewritten for GSAP. Decided: each looping animation has a Pause button, because content that moves by itself for more than five seconds needs one (WCAG 2.2.2), instead of no control.
