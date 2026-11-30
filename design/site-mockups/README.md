# Website mockups

Drafts of the one-page braid website, in the direction the user picked, **A "Ledger"**, light and dark. They are not the site: the build goes into `site/`. They started from the approved skeleton, [0089/A's skeleton.md](../../braids/0089-braid-website-one-page-early-work/A-skeleton-structure-copy-and-storyboards/skeleton.md); the user's later verdicts replaced its diagrams with rows of text and real board crops, and the strand's report lists the new copy. Open the HTML files from a checkout; nothing is loaded from another host.

| File | What it shows |
| --- | --- |
| [page.html](page.html) | The whole page: a calm top, "why add braid", the discipline row, a day with braid as alternating text and crops, then try it. Two crops loop; `?still` pins one frame of each, as in the renders. |
| [frames.html](frames.html), [frames.png](frames.png) | The frames of the two moving crops, each with a caption, and the theme switch states. |
| `ledger.css`, `moving.js`, `theme.js` | Colours and layout; the loops (the site uses plain CSS animations, no third-party script); the theme switch. |
| `crops/` | Zoomed-in crops of the real board, see below. |
| [page-desktop-light.png](page-desktop-light.png), [page-desktop-dark.png](page-desktop-dark.png) | The page at 1280 px. |
| [page-phone-light.png](page-phone-light.png), [page-phone-dark.png](page-phone-dark.png) | The page at 390 px. |

## Crops

Screenshots of `braid board --demo` at 390 px wide and 2x, one project (`?projects=demo`), never a real board. Three things are not the board's own screen: "(recommended)" on one option of the sample question (agents write it into the option; the demo's text has none), the push notification, drawn in HTML with the title and text the board's push has, and the nudge message above `stalled.png`, set in HTML from the text the board sends (`src/board/nudge.ts`). The board has no dark theme, so the crops stay light in the dark page.

| Crop | What it is | Retake when 0086 lands |
| --- | --- | --- |
| `plan.png` | A programme's details: the goal and the plan | no |
| `lanes.png` | The phone's lanes, Needs You open | yes: lanes and their counts change (Held lane) |
| `requests.png` | The phone's Requests view | check: held requests change there |
| `question-1.png` to `question-3.png` | A question, opened, then sent | no |
| `limit-card.png` | A card paused for a usage limit | yes: paused cards and the Held lane |
| `review.png` | The To Review lane with a merge waiting | yes: the lane tabs are in it |
| `decided.png` | Two decided questions | no |
| `stalled.png` | A programme card the board calls stalled (desktop panel) | no |

## Theme

The page follows the system setting. A three-way switch in the header (system, light, dark) overrides it; the choice is remembered in `localStorage`. Without script the switch is hidden and the system setting applies.

## Typefaces

Poppins (400, 600, 700) and Cascadia Code (400), latin subsets in `fonts/`, 52 KB, under the SIL Open Font License 1.1 ([Poppins](fonts/poppins-OFL.txt), [Cascadia Code](fonts/cascadia-code-OFL.txt)).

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
