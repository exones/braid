# Website mockups

Drafts of the one-page braid website, in the direction the user picked, **A "Ledger"**, light and dark. They are not the site, which is built from them in [site/](../../site/index.html). They started from the approved skeleton, [0089/A's skeleton.md](../../braids/0089-braid-website-one-page-early-work/A-skeleton-structure-copy-and-storyboards/skeleton.md); the user's later verdicts replaced its diagrams with rows of text and real board crops, and the strand's report lists the new copy. Open the HTML files from a checkout; nothing is loaded from another host.

| File | What it shows |
| --- | --- |
| [page.html](page.html) | The whole page: a calm top, "why add braid", the discipline row, a day with braid as alternating text and crops, then try it. Two crops loop; `?still` pins one frame of each, as in the renders. |
| [frames.html](frames.html), [frames.png](frames.png) | The frames of the two moving crops, each with a caption, and the theme switch states. |
| `ledger.css`, `moving.js`, `theme.js` | Colours and layout; the loops (the site uses plain CSS animations, no third-party script); the theme switch. |
| `crops/` | Zoomed-in crops of the real board, see below. |
| [page-desktop-light.png](page-desktop-light.png), [page-desktop-dark.png](page-desktop-dark.png) | The page at 1280 px. |
| [page-phone-light.png](page-phone-light.png), [page-phone-dark.png](page-phone-dark.png) | The page at 390 px. |

## Crops

Screenshots of `braid board --demo` at 390 px wide and 2x, one project (`?projects=demo`), never a real board. Where a crop or its surroundings are not the board's own screen: "(recommended)" is added to one option of the sample question (agents write it into the option; the demo's text has none); the demo's provider instance name Claude_Everix is shortened to Claude on the paused card; the stalled card's line is set to "Stalled after a nudge: …", the board's own wording for that state, which the demo doesn't have, and the card is cut above an unrelated question; the push notification is drawn in HTML with the title and text the board's push has; and the nudge message above `stalled.png` is set in HTML from the text the board sends (`src/board/nudge.ts`). The board has no dark theme, so the crops stay light in the dark page.

| Crop | What it is | Retake when 0086 lands |
| --- | --- | --- |
| `plan.png` | A programme's details: the goal and the plan | no |
| `lanes.png` | The phone's lanes, Needs You open | yes: lanes and their counts change (Held lane) |
| `requests.png` | The phone's Requests view | check: held requests change there |
| `question-1.png` to `question-3.png` | A question, opened, then sent | no |
| `limit-card.png` | A card paused for a usage limit (provider name shortened) | yes: paused cards and the Held lane |
| `review.png` | A merge request in the Requests view, with its Merge button | check: held requests change there |
| `decided.png` | Two decided questions | no |
| `stalled.png` | A programme card stalled after a nudge (desktop panel, top part) | no |

## For the build

- **Links:** "View on GitHub" and both "GitHub" links go to `https://github.com/exones/braid`; "Getting started" to `docs/getting-started.md` and "MIT licence" to `LICENSE` on its `main` branch, as full URLs, because `site/` can't reach files outside itself. "See a day with braid" jumps to `#day`.
- **Loops:** two, in CSS keyframes. The push row: the view 2 s, then with the push 4 s. The question row: waiting 2 s, open 3 s, sent 3 s.
- **Reduced motion:** no animation and no Pause control; each loop shows one still, its second frame (the view with the push; the question open with its options), which `data-still="1"` marks in `page.html`.
- **Without script:** the loops are CSS, so they still run and Pause still works. The mockup differs: without script it stacks all the frames, because its loops are script.
- **Pause:** with no script allowed for it, a checkbox styled as the "Pause" / "Play" button that sets `animation-play-state`; it can be reached and operated by keyboard.

## The site's pictures

`site/img/` has the same crops as WebP, retaken with [site-crops.mjs](../source/build/site-crops.mjs) after `npm run build`: `node design/source/build/site-crops.mjs` (needs Chrome or Edge). It makes the edits listed above, and the stalled card reads "for 24m", because a real board shows a stall no sooner than 20 minutes. The PNGs in `crops/` stay as the mockups were approved.

## Theme

The page follows the system setting. A three-way switch in the header (system, light, dark) overrides it; the choice is remembered in `localStorage`. Without script the switch is hidden and the system setting applies.

## Typefaces

Poppins (400, 600, 700), latin subsets in `fonts/`, and Cascadia Code (400), the unmodified upstream file the site ships (`site/fonts/`, Cascadia Code 2407.24; its licence reserves the name, so a subset may not carry it), under the SIL Open Font License 1.1 ([Poppins](fonts/poppins-OFL.txt), [Cascadia Code](fonts/cascadia-code-OFL.txt)).

## Colours

| Token | Use | Light | Dark |
| --- | --- | --- | --- |
| `bg` | Page background | `#FFFFFF` | `#061F36` |
| `surface` | Tinted sections and cards | `#F4F2FB` | `#082A48` |
| `line` | Borders, rules | `#DDD8EE` | `#1E466B` |
| `text` | Text | `#082A48` | `#F4F2FB` |
| `muted` | Secondary text | `#5A6B80` | `#A9B9CC` |
| `accent` | Links, buttons, strands | `#7835EF` | `#A27BFF` |
| `btn-text` | Text on `accent` | `#FFFFFF` | `#061F36` |
| `needs` | Needs you | `#8A4B00` | `#FFC266` |
| `needs-bg` | Question box | `#FFF3DC` | `#33280F` |
| `ok` | Done, passed | `#0B6E63` | `#4FD1BE` |
| `bad` | Failed | `#B3261E` | `#FF9B94` |

## Contrast

WCAG 2.2, rounded down; AA needs 4.5:1 for text.

| Pair | Light | Dark |
| --- | --- | --- |
| `text` on `bg` | 14.6:1 | 15.0:1 |
| `text` on `surface` | 13.1:1 | 13.1:1 |
| `muted` on `bg` | 5.4:1 | 8.3:1 |
| `muted` on `surface` | 4.9:1 | 7.3:1 |
| `accent` on `bg` | 5.9:1 | 5.4:1 |
| `accent` on `surface` | 5.3:1 | 4.7:1 |
| `needs` on `bg` | 6.8:1 | 10.4:1 |
| `needs` on `surface` | 6.1:1 | 9.1:1 |
| `ok` on `bg` | 6.1:1 | 8.9:1 |
| `ok` on `surface` | 5.5:1 | 7.8:1 |
| `bad` on `bg` | 6.5:1 | 8.2:1 |
| `bad` on `surface` | 5.8:1 | 7.2:1 |
| `text` on `needs-bg` | 13.3:1 | 13.0:1 |
| `muted` on `needs-bg` | 4.9:1 | 7.2:1 |
| `needs` on `needs-bg` | 6.1:1 | 9.0:1 |
| `btn-text` on `accent` | 5.9:1 | 5.4:1 |

The recording near the top of the page (`site/img/demo.mp4`, about 15 s, with the still `demo-poster.webp`) was added after the mockups (0089/F). [site-recording.mjs](../source/build/site-recording.mjs) retakes both after `npm run build`: `node design/source/build/site-recording.mjs` (needs Chrome or Edge, and ffmpeg on PATH). It records the demo board at 390 by 640 while it taps and scrolls: what needs you, a question answered with one tap, a programme's plan. It adds a dot where each tap lands, the "(recommended)" of the first edit above, and the shortened provider name. Retake it, with the crops, when 0086 lands. Both scripts start the demo board through [demo-board.mjs](../source/build/demo-board.mjs).
