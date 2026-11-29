`skeleton.md` is the approved skeleton of the braid website: the user's logline as the headline, the six sections with draft copy, the install command as it is today, the storyboards of one main animation and three scenes, the "T3 Code and braid board" screen and the note on building the animations with GSAP. Nothing of the site is made.

Why: the braid's order is skeleton, then mockups, then the page, each approved before the next.

What changed since the last round: the headline is the user's own wording, "Your own dev team that comes to you only when it really needs you."; N1 to N3 are a short note of what was considered; the questions for the user are gone. This item's Change and Completion now say four storyboards, and the logline wordings and the user's pick (the user approved the change). The braid branch (675b818d) is merged in.

The user's verdicts, all applied (fresh-window-avlh, early-violin-aacp, hungry-lemon-6g0q, brave-basket-kn1s, tidy-button-zz4w, salty-turtle-hzyk, bright-camel-xckx "A, approve, four animations"): no stop-everything card (one line about "hold" under the board pictures); the sub-headline about the attention board; "everything lives in Git, no database" at the top; a lead card for the programme manager; the main animation (about 15 s), which merges the old question and PM scenes; the T3 Code and board screen at the top of section 4; animations that replay by themselves; GSAP as a vendored local file.

Where the page differs from the approved outline:

- Four animations, not five: one main animation and three scenes (approved).
- Usage limits pause only while `braid board` runs, and only for providers whose usage T3 Code reports.
- "The user decides what reaches `main`": by default every merge is the user's, and a preset the user chooses can let braid merge more.
- The phone needs Tailscale, and pushes need ntfy.
- "No database" carries small print: the board keeps a little state in local files.

Validation: claims checked against `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md` and `docs/cli.md`; GSAP's version, licence line and file sizes read from the npm package (3.15.1). Gate: `npm run verify` passed on Windows on this text (993 tests: 992 pass, 0 fail, 1 skipped).

Docs: none affected (the skeleton changes no behaviour; the site's docs are 0089/E).

Open: nothing in this item.

Decisions: the user's: the logline; the skeleton approved with four animations; replay on auto; GSAP, one local file, no build. Mine: the programme manager as a wide lead card above the four; the T3 screen inside section 4, so the page keeps six sections; in the main animation a braid runs one strand at a time and two braids run at once, as braid does; a Pause button on each looping animation (WCAG 2.2.2).

For later items:
- 0089/B and 0089/C: the page budget is 850 KB uncompressed.
- 0089/B and 0089/C: the traced logo SVGs in `design/` are 50 to 80 KB each, which matters for that budget (150 KB for logo and favicon).
- 0089/B and 0089/C: each looping animation needs a Pause button (and step dots), because content that moves by itself for more than five seconds needs one (WCAG 2.2.2).
- 0089/C: GSAP's licence is its own, not MIT, and its npm package has no licence file, so C ships a notice beside the vendored files; 0089/E documents it.
