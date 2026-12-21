# 0183/A: Mockups: a calmer Questions panel

## What changed

One self-contained page, `mockups.html` (open it from this folder; the button at the top switches light and dark, `#dark` starts dark, `#f3` shows one frame), and `screenshots/` with every frame in light and dark (`f1` to `f8`, 1980 px wide). Test data only; nothing in `web/`, `src/`, tests or docs changed. The panel in the frames is real HTML at its real width, the edge in frame 3 really drags, and the width table under frame 2 is read from layout in the page. Every count, "oldest" and chip in the page is derived from one list of invented questions (12 in the list, 4 Not active, 6 Snoozed, 12 Decided), and each question is in one place only.

Revised after the coordinator's review: no false "stops programme" (rule 10), counts that add up, one place per question, lanes and their default-open state read from `web/src/App.tsx`, the merge-request wording, the phone's single opened row, and the drag and keys driven in a real browser.

## Design choices (what the page proposes)

- **Lanes:** as on today's board, in this order: Needs You, Working, Queued, Held, Not started, Done. `useOpenLanes` opens all but Done by default, so **five open lanes and Done folded** ask for 5 × 160 + 48 + 5 × 10 + 24 = **922 px**.
- **Widths:** programmes 320 px (rail 56), both read from `web/src/App.tsx`. Questions panel: smallest 360, first 480, largest 720, and never more than leaves the lanes their minimum. Lane minimum 160 px, folded lane 48 px, gap 10 px.
- **Both side panels together** from 320 + 360 + 922 = **1602 px**, about where the old 1600 px rule was; below that opening one folds the other, as today. At 1400 the first width is cut to 422 px (Programmes a rail). At 1280 the lanes can't have 160 px each beside even the smallest panel (56 + 360 + 922 = 1338), so they scroll sideways; folding Held fits them. At 1920 the largest is 678 px (720 from a 1962 px window).
- **Edge:** a hairline at rest; under the pointer it thickens, shows a grip and the tooltip with the keys; dragged it is solid with the width beside it. A `separator` with a value: Tab to it, ←/→ 16 px, Shift 64 px, Home smallest, End largest, **double-click or Enter back to 480**. The width is kept in local storage.
- **Rows:** below 520 px of panel width a row takes two lines (code, kind, badge, age, snooze icon; then the question, two lines at most). The brief's "about 440" gave only 27 characters at the first width (480), so the page uses 520 (approved).
- **Folded groups** at the bottom: Not active, Snoozed, Decided, each with its count. Not active rows say why (held by you or by its programme, queued at a place, not started); Snoozed rows say until when and have "Bring back"; a snoozed programme is one line with its questions below it.
- **Snooze menu:** Tomorrow, In 3 days, Next week, Pick a date, each with its day at 09:00 (fixed sample date Mon 21 Dec 2026). The T3 approval says the agent keeps waiting and gets no message; the merge request says the PR stays open and nothing is merged (its asker is told, like any other).
- **Badges** only when true. working-product's own question shows none while three of its braids run; "stops programme" appears only in frame 6's docs-refresh example, where nothing runs.
- Desktop buttons are icons with tooltips; "Bring back" and the phone's "Snooze…" have words; phone targets are at least 44 px (sheet rows 52 px).

## Rules of the parent brief, and where they are seen

| Rule | Frame |
| --- | --- |
| 1 snooze, folded Snoozed group, asker told, PC and phone alike | 4, 5, 8 |
| 2 held, queued, not started go to Not active | 4 |
| 3 panel on the left, dragged width, phone unchanged | 1, 3, 8 |
| 4 "stops" only when true | 1, 6 |
| 5 a request says what it is about, also from a PM | 1, 6 |
| 6 `--about` and the printed suggestion | not visible: a command line (B builds it) |
| 7 no guessing from text; no `about` stays the programme's | 6 (the purely PM row) |
| 8 exact Not active and what stays visible | 4 (list under the group's heading; T3 pinned and the plan row in 1) |
| 9 cards keep their lanes; chip counts it; click unfolds | 7 |
| 10 true "stops" and "can't start" | 1, 6 |
| 11 where a snooze is stored | not visible: the record branch |
| 12 times, "back from snooze" at the top | 5 (days), 4, 7 |
| 13 a snoozed programme covers its questions; "Bring back" lifts one | 4, 5, 7 |
| 14 snoozed merge request and T3 approval | 5 |
| 15 card of a snoozed question keeps its lane, badge | 1, 7 |
| 16 snoozed and Not active at once | 4 (text) |
| 17 widths, panels together, two-line rows | 1, 2, 3 |
| 18 a held programme's PM question in Not active | 4 (docs-refresh) |
| 19 a braid waiting on a snoozed question takes no slot | 7 |

## Decided by the user

The user approved the design (request salty-blanket-66a8, 2026-12-21 23:30Z: "A. Approve, all recommended"). **0183/B builds from these values:**

1. **Rows take two lines below 520 px of panel width.** Not chosen: keep 440 px (rows at 480 would show only about 27 characters).
2. **The panel's first width is 480 px.** Not chosen: 560 px.
3. **A lane's minimum width is 160 px.** Not chosen: 180 px (both side panels would then stay open only from 1702 px).
4. **The first width comes back on a double-click or Enter on the edge; no reset button in the header.** Not chosen: an extra reset button.

The rest of the design (smallest 360 and largest 720 px, programmes 320 px or a 56 px rail, both side panels open from 1602 px, Decided folded last) was approved as shown.

## Verified

- Every frame loads without script errors, light and dark: headless Chrome, `--dump-dom` of each `#f1` to `#f8`; the page's error box is empty (16 screenshots in `screenshots/`).
- Counts add up (read from the frames): list 12 = 2 pinned + demo 7 + api 3; working-product (demo) 5 = its chip; Not active 4, Snoozed 6 (3 of them under inbox-sweep, as its card says), Decided 12; frame 7 filtered to working-product: 5 of 12, Not active 2, Snoozed 1.
- Drag and keys driven in headless Chrome over its DevTools port (script kept outside the repository), on frame 3's live board at a 1920 px window with Programmes open (smallest 360, largest 678). Width after each step (the edge's value, the panel's CSS width and one open lane's width agree):

| Step | Panel width | One open lane |
| --- | --- | --- |
| 1 load | 480 | 200 |
| 2 drag +100 px | 580 | 180 |
| 3 drag far left, past the smallest | 360 | 224 |
| 4 drag far right, past the largest | 678 | 160 |
| 5 ArrowLeft | 662 | 163 |
| 6 Shift+ArrowLeft | 598 | 176 |
| 7 ArrowRight | 614 | 173 |
| 8 Shift+ArrowRight | 678 | 160 |
| 9 Home | 360 | 224 |
| 10 ArrowLeft at the smallest | 360 (stays) | 224 |
| 11 End | 678 | 160 |
| 12 ArrowRight at the largest | 678 (stays) | 160 |
| 13 Enter | 480 | 200 |
| 14 drag +120 px | 600 | 176 |
| 15 double-click | 480 | 200 |
| 16 drag +80 px | 560 | 184 |
| 17 after a reload | 560 | 184 |

- Measured in the page (frame 2's table; offscreen layout at each width; sample question of 60 characters; at least 25 characters must show). Everything passes:

| Window | Programmes | Questions | Open lanes | One lane | Lanes | Characters shown |
| --- | --- | --- | --- | --- | --- | --- |
| 1920 | 320 | 480 | 5 | 200 | fit | 144 (2 lines of 72) |
| 1920 | 320 | 360 | 5 | 224 | fit | 104 |
| 1920 | 320 | 678 (asked 720) | 5 | 160 | fit | 68 (1 line) |
| 1920 | 320 | 480 | 6 | 174 | fit | 144 |
| 1400 | rail | 422 (asked 480) | 5 | 160 | fit | 126 (2 lines of 63) |
| 1400 | rail | 360 | 5 | 172 | fit | 104 |
| 1400 | rail | 360 | 6 | 160 | scroll sideways | 104 |
| 1400 | 320 | rail | 5 | 180 | fit | – |
| 1280 | rail | 360 (asked 480) | 5 | 160 | scroll sideways | 104 |
| 1280 | rail | 360 | 6 | 160 | scroll sideways | 104 |
| 1280 | 320 | rail | 5 | 160 | scroll sideways | – |
| 1280 | 320 | rail | 6 | 160 | scroll sideways | – |

- The width check can fail: with the brief's 440 px breakpoint the first-width row showed "Should the export ship bef…", 27 characters on one line (seen in an earlier screenshot of this page), the reason for question 1.
- Lane names, order and default-open lanes: `LANES_ORDER`, `SHORT_LABEL`, `OPEN_LANES` in `web/src/App.tsx` (read); `useOpenLanes` lets a lane's remembered choice win, so a user may have others folded.
- `braid check`: `braids OK: 174 braids, 324 strands` (two warnings about other items, not this one); `braid check --changed origin/braid/0183-a-calmer-questions-panel`: the same line, no error.

## Assumed or not checked

- assumed: the real board's lane cards are about the page's size; the numbers are for this page, not the built board (0183/B measures that).
- assumed: with a user's own folded lanes the fit changes; the page shows the defaults.
- not checked: touch input on the phone frames (they are pictures plus the sheet, not a working phone).

## Docs

none affected: only files under `braids/` change; `docs/board.md` is rewritten by 0183/C after the design is built.

## Impact

no impact outside its own code (a page and screenshots under `braids/`).

For later items: B builds the edge as a `separator` with the keys above and reads `OPEN_LANES` for the minimum. C builds the snooze menu text from frame 5.

Needs the user: none (the design and the four width choices are approved, above).
