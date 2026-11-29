`skeleton.md` is a proposal for the user's review, second round of the converge loop: three logline wordings (N1 recommended, used as the headline), the six sections with draft copy, the install command as it is today, the storyboards of one main animation and three scenes, the "T3 Code and braid board" screen and the note on building the animations with GSAP. Nothing of the site is made.

Why: the braid's order is skeleton, then mockups, then the page, each approved before the next.

The user's verdicts are applied (fresh-window-avlh, early-violin-aacp, hungry-lemon-6g0q, brave-basket-kn1s, tidy-button-zz4w): the new logline wordings; no stop-everything card (one line about "hold" under the board pictures); the sub-headline about the attention board; "everything lives in Git, no database" at the top; a lead card for the programme manager; the main animation (about 15 s), which merges the old question and PM scenes; the T3 Code and board screen at the top of section 4; animations that replay by themselves; and the build note rewritten for GSAP as a vendored local file (core and ScrollTrigger, 118 KB uncompressed, so the page budget is now 850 KB).

Where the page differs from the approved outline:

- The outline's five sequences are now four: one main animation and three scenes. The 0089/A Completion box says "five storyboards", so it is unticked; it and the braid's "five animated sequences" box need rewording.
- Usage limits pause only while `braid board` runs, and only for providers whose usage T3 Code reports.
- "The user decides what reaches `main`": by default every merge is the user's, and a preset the user chooses can let braid merge more.
- The phone needs Tailscale, and pushes need ntfy.
- "No database" carries small print: the board keeps a little state in local files.
- GSAP's licence is its own, not MIT: the docs (0089/E) must say so, and 0089/C ships its notice beside the files (the npm package holds only the header comment and the link, no licence file).

Validation: claims checked against `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md` and `docs/cli.md`; GSAP's version, licence line and file sizes read from the npm package (3.15.1); `npm run verify` passed on Windows on this text (993 tests: 992 pass, 0 fail, 1 skipped). Two earlier runs on it failed with C: full (the second with its temporary files moved to F:).

Docs: none affected (the skeleton changes no behaviour; the site's docs are 0089/E).

Open: the user's verdict on this round, so the Completion box for the verdicts stays unticked. The braid's and 0089/C's briefs still say five animations.

Decisions: my own: the programme manager as a wide lead card above the four; the T3 screen inside section 4, so the page keeps six sections; in the main animation a braid runs one strand at a time and two braids run at once, as braid does; a Pause button on each looping animation, because content that moves by itself for more than five seconds needs one (WCAG 2.2.2). User: the verdicts above (replay on auto; GSAP, one local file, no build).
For later items: there are four animations, not five; C ships GSAP's licence notice and E documents that it is not MIT; the mockups need the Pause button and step dots; the traced logo SVGs in `design/` are 50 to 80 KB each, which matters for the weight budget.
Needs the user: scope: this is the revised website skeleton to review before any mockup: which of N1 to N3 is the logline, whether the revised page stands, and that the five animated sequences of the plan are now four (the Completion boxes need that wording).
