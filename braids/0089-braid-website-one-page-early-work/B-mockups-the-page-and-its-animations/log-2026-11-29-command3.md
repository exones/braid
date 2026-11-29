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
