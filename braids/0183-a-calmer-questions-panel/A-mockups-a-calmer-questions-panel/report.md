# 0183/A: Mockups: a calmer Questions panel

## What changed

One self-contained page, `mockups.html` (open it from this folder; the button at the top switches light and dark, `#dark` starts dark, `#f3` shows one frame), and `screenshots/` with every frame in light and dark (`f1` to `f8`, 1980 px wide). Test data only; nothing in `web/`, `src/`, tests or docs changed. The panel in the frames is real HTML at its real width (rows answer to the panel's width), the edge in frame 3 can really be dragged, and the width table under frame 2 is read from layout in the page, not typed in.

## Design choices (what the page proposes)

- **Widths:** programmes 320 px (rail 56). Questions panel: smallest 360, first 480, largest 720, and never more than leaves the open lanes their minimum. Lane minimum 160 px, folded lane 48 px, gap 10 px. The 1600 px rule becomes a computed one: both side panels stay open from 320 + 360 + four open lanes (810) = **1490 px**.
- **Fit:** a remembered width is cut down to what fits (at 1280 the first 480 shows as 414). Lanes scroll sideways only when the open lanes times 160 px don't fit (all six open at 1400 or 1280).
- **Edge:** a hairline at rest; under the pointer it thickens, shows a grip and the tooltip with the keys; dragged it is solid with the width beside it. A `separator` with a value: Tab to it, ←/→ 16 px, Shift 64 px, Home smallest, End largest, **double-click or Enter back to 480**.
- **Rows:** below 520 px of panel width a row takes two lines (code, kind, badge, age, snooze icon; then the question, two lines at most). The brief's "about 440" gave only 27 characters at the first width (480), so the page uses 520.
- **Folded groups** at the bottom: Not active, Snoozed, Decided, each with its count. Rows say why they are in Not active (held by you or by its programme, queued at a place, not started) and until when in Snoozed (with "Bring back"). A snoozed programme is one line with its questions below it.
- **Snooze menu:** Tomorrow, In 3 days, Next week, Pick a date, each with its day at 09:00 (fixed sample date Mon 21 Dec 2026). The T3 approval and merge request menus add the extra line.
- **Badges** only when true; a PM question shows "about <braid, strand or plan row>" on a second line.
- Desktop buttons are icons with tooltips; "Bring back" and the phone's "Snooze…" have words; phone targets are at least 44 px (sheet rows 52 px).

## Rules of the parent brief, and where they are seen

| Rule | Frame |
| --- | --- |
| 1 snooze, folded Snoozed group, asker told, PC and phone alike | 4, 5, 8 |
| 2 held, queued, not started go to Not active | 4 |
| 3 panel on the left, dragged width, phone unchanged | 1, 3, 8 |
| 4 "stops" only when true | 6 |
| 5 a request says what it is about, also from a PM | 1, 6 |
| 6 `--about` and the printed suggestion | not visible: a command line (C builds it) |
| 7 no guessing from text; no `about` stays the programme's | 6 (last PM row) |
| 8 exact Not active and what stays visible | 4 (list under the group's heading; T3 pinned and plan row in 1) |
| 9 cards keep their lanes; chip counts it; click unfolds | 7 |
| 10 true "stops" and "can't start" | 6 |
| 11 where a snooze is stored | not visible: the record branch |
| 12 times, "back from snooze" at the top | 5 (days), 4, 7 |
| 13 a snoozed programme covers its questions; "Bring back" lifts one | 4, 5, 7 |
| 14 snoozed merge request and T3 approval | 5 |
| 15 card of a snoozed question keeps its lane, badge | 7 |
| 16 snoozed and Not active at once | 4 (text) |
| 17 widths, panels together, two-line rows | 1, 2, 3 |
| 18 a held programme's PM question in Not active | 4 |
| 19 a braid waiting on a snoozed question takes no slot | 7 |

## Open questions for the user

1. **Two-line rows below 520 px (not 440).** Recommended **A: 520**: at the first width (480) every row takes two lines, so a question shows in full (about 70 characters per line). B: keep 440: rows at 480 stay on one line and show only about 27 characters of the question.
2. **First width.** Recommended **A: 480**. B: 560, with the lanes keeping their minimum only from 1550 px up.
3. **Lane minimum.** Recommended **A: 160 px**; a card's name wraps to two lines at that width. B: 180 px, calmer cards, but two of six lanes then need a window of 1850 px.
4. **Back to the first width.** Recommended **A: double-click, or Enter on the edge**. B: also a "reset" button in the panel header.
5. **Where Decided sits.** Recommended **A: folded last, under Snoozed** (as in the frames). B: unchanged, open below the list.

## Verified

- Page loads without script errors in every frame, light and dark: headless Chrome, `--dump-dom` of each `#f1` to `#f8`, the page's error box is empty (16 screenshots in `screenshots/`).
- Measured in the page (frame 2's table, offscreen layout at each width, sample question of 60 characters). Window / programmes / questions / one open lane / characters shown, all passing (at least 25):

| Window | Programmes | Questions | Open lanes | One lane | Lanes | Question characters shown |
| --- | --- | --- | --- | --- | --- | --- |
| 1920 | 320 | 480 (first) | 4 | 238 | fit | 144 (2 lines of 72) |
| 1920 | 320 | 360 (smallest) | 4 | 268 | fit | 104 (2 lines of 52) |
| 1920 | 320 | 720 (largest) | 4 | 178 | fit | 75 (1 line) |
| 1920 | 320 | 480 | 6 | 174 | fit | 144 |
| 1400 | rail | 480 | 4 | 174 | fit | 144 |
| 1400 | rail | 360 | 4 | 204 | fit | 104 |
| 1400 | rail | 360 (cut) | 6 | 160 | scroll sideways | 104 |
| 1400 | 320 | rail | 4 | 214 | fit | – |
| 1280 | rail | 414 (480 cut) | 4 | 160 | fit | 122 (2 lines of 61) |
| 1280 | rail | 360 | 4 | 174 | fit | 104 |
| 1280 | rail | 360 | 6 | 160 | scroll sideways | 104 |
| 1280 | 320 | rail | 4 | 184 | fit | – |

- The check can fail: with the brief's 440 px breakpoint the first-width row showed "Should the export ship bef…", 27 characters on one line (seen in an earlier screenshot of this page), the reason for question 1.
- Dragging and the keys: not exercised in a browser by me (headless screenshots only); the handlers are in the page.
- `braid check`: `braids OK: 174 braids, 324 strands` (two warnings about other items, not this one).

## Assumed or not checked

- assumed: which lanes are open by default (the page takes Needs you, Working, Queued and To do open; Held and Done folded). Read `useOpenLanes` before B.
- assumed: the real programme panel is 320 px and its rail 56 px (read from `web/src/App.tsx`, not measured live).
- assumed: fonts and card contents of the real board differ a little from the page's; the numbers are for this page.
- not checked: the drag and keyboard behaviour by hand in a real browser.

## Docs

none affected: only files under `braids/` change; `docs/board.md` is rewritten by 0183/C after the design is built.

## Impact

no impact outside its own code (a page and screenshots under `braids/`).

For later items: B reads `useOpenLanes` for the defaults and builds the edge as a `separator` with the keys above. C builds the snooze menu text from frame 5.

Needs the user: the design above, and the five open questions.
