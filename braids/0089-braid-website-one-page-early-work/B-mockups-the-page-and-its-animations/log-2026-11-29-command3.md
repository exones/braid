## 2026-11-29 22:14Z

Decided: the sample typefaces are vendored as latin woff2 subsets with their OFL 1.1 texts in design/site-mockups/fonts/ (from the @fontsource npm packages), so the page loads nothing from another host and renders the same on any machine. Cheap to reverse; the fonts of the directions the user does not pick go away after the pick.

## 2026-11-29 22:14Z

Decided: all three directions keep the logo in its own colours (design/README.md forbids recolouring the strands); they differ in surfaces, accent, status colours, typefaces and shape. A uses the brand tokens as they are, B and C depart further. Contrast is computed for every text/background pair the samples use; the lowest is 4.7:1 (A, Violet Light on Navy cards, dark).

## 2026-11-29 22:49Z

User's verdict on the design direction (ancient-kitten-0coy), through the coordinator, in the user's words: "A: Ledger, in both light and dark." Step 2 starts: the full mockups in Ledger.

## 2026-11-29 22:54Z

User's addition with the Ledger pick, through the coordinator (from the PM), in the user's words: "Switch would be nice". The coordinator's reading: the page follows the system setting by default; a small light/dark switch in the header overrides it and is remembered (localStorage, in the build); with no script the system setting still applies.

## 2026-11-29 22:54Z

Decided: the switch is three-way (system, light, dark) as three icon buttons, because a two-way toggle cannot hand the page back to the system setting once pressed. It is hidden until the script runs, so without script there is no dead control.

## 2026-11-29 22:55Z

Decided: applying the polish notes of the PR 419 review. The main animation's last 2 s are spread out: 0042/B ticks done in row 5 and 0042/C in row 6 (it goes on while the question waits), so row 7 holds the answer, the live check, the merge and 0044. The reduced-motion still shows the moment the question is open (row 5); the rest is in its numbered list.

## 2026-11-29 22:55Z

Decided: the merge copy, changed from the approved skeleton per the same review, for the user to confirm with the mockups. Card and "Not a fixed process": "A programme manager runs free: it merges after review, green CI and its own live check. Or keep main yours with one line in AGENTS.md, and merge every pull request into it yourself." Under the main animation: "Or keep main yours, and do the merges yourself."

## 2026-11-29 22:55Z

Decided: directions.html, its PNGs and the fonts of Logbook and Control room are removed; page.html supersedes it, and design/site-mockups/README.md keeps the Ledger colours, contrast and typefaces. The three directions stay in history at b809e4ff.

## 2026-11-29 22:56Z

User's addition, through the coordinator (from the PM), in the user's words: "for the site let's be honest that it's an early preview". The coordinator's reading: say "Early preview" clearly near the top (badge or line by the headline), one short plain note on what it means (it works and the author uses it daily; expect rough edges and changes; install from the repository, no npm release yet), and no claim of stability or production readiness anywhere on the page.

## 2026-11-29 23:35Z

User's verdict on the mockups (busy-tiger-llo6, B: change it), through the coordinator; the full answer is in `braid decisions 0089/B`. In short: a much calmer hero; far fewer diagrams, replaced by a checkerboard of short text and zoomed-in crops of the real board UI, told from the visitor's side as their day with braid; the worker proposes whether one main animation stays; everything else stands. The board-pictures question (gentle-guitar-04qi) is withdrawn as superseded.

## 2026-11-29 23:35Z

User's addition, through the coordinator (from the PM), in the user's words: "it should be very clear what it gives to the user compared to just working with Claude Code or with T3." The coordinator's reading: answer early "I already use Claude Code or T3 Code; why add braid?" with a fair before and after (braid runs on top of them, not instead), plain and in the visitor's voice. The user expects a few rounds, then polishing.

## 2026-11-29 23:42Z

User's addition, through the coordinator (from the PM), in the user's words: braid "introduces discipline and makes a stable development framework". The coordinator's reading: agents work inside a fixed process (own branch, brief, gate, independent review, PR, decisions in Git); give it a visible place with real UI; show the PM's pick of wording ("Discipline, built in." / "Your agents work like a well-run team.") and list the others; avoid "stable" and claim nothing about braid's own maturity.

## 2026-11-29 23:45Z

Decided: for the revision, the before and after sits right under the hero, then "Discipline, built in." as one row of its own (crop: the board's decided list), then the day with braid in six rows ordered as the visitor's day. The hero loses the large strand symbol, to be calm. Proposed to the user, not decided: no separate main animation; the slim four-step strip is drawn in frames.html only.

## 2026-11-29 23:45Z

Found while writing the comparison: T3 Code has its own auto-resume after a usage limit (docs/board.md, "Provider limits"), so the page doesn't claim that only braid resumes; it says braid pauses agents before the limit.

## 2026-11-30 00:24Z

User's verdict on the revised mockups (polite-forest-v8ip), through the coordinator, in the user's words: "A: approved, go build the first version. Add one row to A day with braid: the board nudges an agent that is stuck, or that ended its turn without finishing the work, so nothing silently stops." The approval also covers rewording the Completion boxes from four animations to the rows and their moving crops.

## 2026-11-30 00:24Z

User's answers to the three open questions, through the coordinator, taking the PM's recommendations ("I like it ... go first version"): sleepy-magnet-i08y A, no main animation; green-forest-675k A, "Discipline, built in." with "Your agents work like a well-run team."; windy-lion-8zl1 B, plain CSS, no GSAP.

## 2026-11-30 00:25Z

Decided: the nudge row says what docs/board.md does, not more: the board nudges the coordinator or programme manager when nothing is running or asked, after ten minutes, and shows the stall ten minutes later; it never nudges an agent that is still running, so the page doesn't say "stuck". Its crop is the demo board's stalled programme card, with the board's nudge message set in HTML above it.

## 2026-11-30 00:53Z

Decided: applying the blocking review of PR 422. The licence texts in design/site-mockups/fonts/ are replaced with the upstream ones (Cascadia Code now with Microsoft's notice). Four approved lines are narrowed to what docs/board.md and the other page copy support (listed old and new in report.md, for the user to be told). The three crops it questioned are retaken, with the sample-text edits named in the mockup README.
