`skeleton.md` is the approved skeleton of the braid website: the user's logline as the headline, the six sections with draft copy, the install command as it is today, the storyboards of one main animation and three scenes, the "T3 Code and braid board" screen and the note on building the animations with GSAP. Nothing of the site is made.

Why: the braid's order is skeleton, then mockups, then the page, each approved before the next.

What changed since the last round: the headline is the user's own wording, "Your own dev team that comes to you only when it really needs you."; N1 to N3 are a short note of what was considered; the questions for the user are gone. This item's Change and Completion now say four storyboards (the user approved four animations). The braid branch (675b818d) is merged in.

The merge copy, on the user's answer spicy-pencil-27wz ("merge yourself or let programme manager run free"): section 2's card and section 5's line now offer the two choices, as the `braid-pm` skill has them; the main animation ends with the PM's live check and merge of 0042, with an "or merge it yourself" line; scene 2 shows you merging, with the free variant under it, and its advantage no longer says nothing lands without you seeing it. The wording is mine, in the spirit of the answer. The braid branch (9ea0efb0) is merged in.

After the PR review (https://github.com/exones/braid/pull/419#issuecomment-7261233455): bright-camel-xckx is in the log; the logline Completion box and Change line are back to "three to five logline wordings", which the skeleton meets with the user's pick and three considered wordings, each with its tone (rewording that box was not approved, and an earlier version of this report wrongly said it was). The skeleton gained: GSAP core as the only GSAP file; the logo plan within 150 KB; the main animation's still layout, the markup and print; pause and re-entry behaviour; time per frame for each scene; the missing made-up data; the T3 screen marked as simplified; the pause footnote under scene 3; the reviewer that never commits; and `gh` in the install needs.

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

Decisions: the user's: the logline; the skeleton approved with four animations; replay on auto; GSAP, one local file, no build. Mine: the programme manager as a wide lead card above the four; the T3 screen inside section 4, so the page keeps six sections; in the main animation a braid runs one strand at a time and two braids run at once, as braid does; a Pause button on each looping animation (WCAG 2.2.2); `IntersectionObserver` instead of ScrollTrigger, so one GSAP file ships.

For later items:
- 0089/B and 0089/C: the page budget is 850 KB uncompressed; the scripts are `gsap.min.js` and our `animations.js`, no ScrollTrigger.
- 0089/B and 0089/C: logo and favicon get 150 KB; the traced SVGs used as separate files come to about 308 KB, so follow the skeleton's one-inline-logo plan.
- 0089/B and 0089/C: each looping animation needs a Pause button (and step dots), because content that moves by itself for more than five seconds needs one (WCAG 2.2.2).
- 0089/C: GSAP's licence is its own, not MIT, and its npm package has no licence file, so C ships a notice beside the vendored file; 0089/E documents it.
- Leftover: `README.md` and `docs/getting-started.md` don't list the GitHub CLI (`gh`) as an install need; `docs/board.md` does.
- Leftover: `braid log` given a multi-line text argument from Git Bash on Windows recorded only the first paragraph and reported success; `--file` records it whole (cause not checked).
