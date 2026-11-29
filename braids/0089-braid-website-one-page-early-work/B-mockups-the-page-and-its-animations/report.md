# 0089/B: step 1, design directions (a proposal, waiting for the user's pick)

Context: before any mockup of the braid website, the user asked for the overall direction in colours and typography. Three directions are ready to pick from. Step 2 (the mockups) has not started.

## What changed

- `design/site-mockups/directions.html`: the three directions side by side, each with the approved headline and sub-headline and one board card on the skeleton's made-up data, in light and dark, then its palette, contrast table and typefaces.
- `design/site-mockups/directions-samples.png` (the samples only) and `directions.png` (the whole page), rendered at 1800 px wide.
- `design/site-mockups/fonts/`: latin subsets of the sample typefaces with their licence texts. The fonts of the directions not picked are removed in step 2.

## The directions

| | A. Ledger | B. Logbook | C. Control room |
| --- | --- | --- | --- |
| Mood | Calm, exact, trustworthy: the brand as it is | A well-kept logbook: warm paper, ink, a serif | An operations console: crisp, dense, one signal colour |
| Light: background, text, accent | `#FFFFFF`, `#082A48`, `#7835EF` | `#F8F3E8`, `#14243A`, `#5B27C4` | `#EEF1F5`, `#0B1220`, `#00684F` |
| Dark: background, text, accent | `#061F36`, `#F4F2FB`, `#A27BFF` | `#171510`, `#F1EADA`, `#B9A0FF` | `#080C14`, `#E8EEF8`, `#3EE6B0` |
| Primary button, light and dark | Violet `#7835EF`, `#A27BFF` | Ink navy `#082A48`, cream `#F1EADA` | Ink `#0B1220` with mint text, mint `#3EE6B0` |
| Typefaces (all SIL OFL 1.1) | Poppins, Cascadia Code (52 KB) | Newsreader, Source Sans 3, IBM Plex Mono (68 KB) | Space Grotesk, JetBrains Mono (46 KB) |
| Lowest contrast of any pair | 4.7:1 | 6.0:1 | 5.9:1 |

**Recommended: A.** The logo, the favicon and the social preview already look like this, its two typefaces are the ones the skeleton's weight budget names, and violet (strands), amber (needs you) and teal (working, done) stay easy to tell apart in the animations. Its weakness: it is the least distinctive of the three. B stands out most from other developer tools but reads more like a publication; C looks the most like a tool for developers but moves furthest from the brand, with mint taking violet's place as the action colour.

## Why these

- The logo keeps its own colours in all three, because `design/README.md` forbids recolouring it.
- One direction (A) stays close to `design/`, as the brief asks; B and C depart in different ways.

## Validation

- Contrast (WCAG 2.2) is computed from the same hex values the samples use, for 14 text and background pairs per direction in light and dark; the scratch script that wrote the page (not committed) stops below 4.5:1. Printed figures are rounded down. Borders, progress bars and the faint dot grid of C are not text and are not in the tables.
- Rendered in headless Chrome: every vendored font loaded, no broken image, no request other than local files, no horizontal scroll at 390 px.
- Gate: `npm run verify` on Windows exited 1 after about 23 minutes: 993 tests, 991 passed, 1 skipped, 1 failed with `EPERM` on a file rename in `test/reviews.test.ts`. That file alone then passed 26 of 26. This change touches no code. The whole gate was not run again, so its Completion box stays unticked.

## Docs

None affected: nothing under `docs` in `BRAID.md` describes the website or these files. `design/README.md` still describes the brand; if B or C is picked, 0089/E should say the website departs from its typography.

## Open

- The user's pick (A, B, C, or changes to one).
- Size: 23 files, above the brief's "4 to 8", because of the font files and their licences.

For later items: if B or C is picked, the skeleton's font line in the weight budget (Poppins and Cascadia Code, 100 KB) changes its typefaces; the budget itself holds.

Needs the user: none beyond the pick the brief asks for.
