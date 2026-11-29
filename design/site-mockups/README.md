# Website mockups

Drafts of the one-page braid website, in the direction the user picked, **A "Ledger"**, light and dark. They are not the site: the build goes into `site/`. Structure, copy and storyboards come from the approved skeleton, [0089/A's skeleton.md](../../braids/0089-braid-website-one-page-early-work/A-skeleton-structure-copy-and-storyboards/skeleton.md). Open the HTML files from a checkout; nothing is loaded from another host.

| File | What it shows |
| --- | --- |
| [page.html](page.html) | The whole page. The animations step through their key frames as a sample of the rhythm; there is no tweening. `?still` pins one frame of each, as in the renders. |
| [frames.html](frames.html) | Every key frame with a caption, the main animation's reduced-motion still, and the states of the theme switch. |
| `ledger.css`, `stages.js`, `theme.js` | Colours and layout; the frame drawings; the theme switch. |
| [page-desktop-light.png](page-desktop-light.png), [page-desktop-dark.png](page-desktop-dark.png) | The page at 1280 px. |
| [page-phone-light.png](page-phone-light.png), [page-phone-dark.png](page-phone-dark.png) | The page at 390 px. |
| [frames-main.png](frames-main.png), [frames-scenes.png](frames-scenes.png), [switch.png](switch.png) | The main animation's frames and still; the scenes' frames; the switch. |

The board pictures on the page are [docs/images/board.png](../../docs/images/board.png) and `board-phone.png`, taken from the demo board. The real board has no dark theme, so they stay light in the dark page. Links to GitHub and "Getting started" are placeholders.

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
