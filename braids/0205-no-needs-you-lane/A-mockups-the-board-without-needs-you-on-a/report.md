# 0205/A Mockups: the board without Needs You

## What changed and why

The braid removes the Needs You lane. Before anything is built, the user has to see and approve how the board looks without it. This strand adds `mockups/board.html` (one self-contained page on made-up data) and one picture per frame. No product code.

The pictures are a proposal. No verdict has come yet, so the "every verdict" box stays open.

| Picture (in `mockups/`) | What it shows |
| --- | --- |
| `1-board-desktop.png` | The whole board on a desktop: no lane, cards in their real lanes with the two marks, "8 for you" in the header and in the Questions panel. |
| `2-cards.png` | One card of each kind: waits for you (one question; 2 of 3 strands), the question is with the PM, something broke (PM told; in your Questions; left by you), both at once, and broke beside 0204's "came back". |
| `3-panel.png` | The panel: two decisions, a handover with Merge, "Merge PR #91" without a request (only Open PR and Open thread), an opened checks alarm with Open thread, Open PR and Leave it, a stall, a weekly limit, a silent PM. |
| `4-panel-empty.png` | Nothing waits for you while two alarms are still with agents. |
| `5-programmes.png` | The programmes panel: the count in parts (5 + 2 + 1 without a programme = 8), a silent PM, and the phone's folded strip. |
| `6-phone.png` | 360 wide: the board without the Needs You tab, and Requests from its top: the questions folded, then an alarm open. |

## Open choices for the user

1. **How strong the red mark is** (`2-cards.png`). A: a red bar and red words. B: red card edge and a solid red box. Recommended A: 0204's "came back" already owns the red box and edge, so the two reds stay apart.
2. **Where the alarms stand in the panel** (`3-panel.png`). A: an own group "Something broke" below the questions, with the weekly limit and the silent PM. B: among the questions, in each programme's group, by age. Recommended A: they have no options to pick, so they don't break the run through the questions.
3. **What the panel says while only agents have alarms** (`4-panel-empty.png`). A: "Nothing waits for you" and a quiet list "With agents: 2". B: only the empty line. Recommended A: an empty panel then doesn't read as "all is well". This is not in the braid's brief, so B costs less to build.

## Things the pictures settle that the briefs did not say

A verdict may change these; the coordinator can carry them into the briefs:

- The header gets a chip "8 for you". Today the header has no count (0205/D).
- A card whose alarm the user left keeps a grey line "you left it at 13:05" (0205/C, 0205/D).
- "The question is with the PM" keeps today's quiet line and gets no mark (0205/D).
- The merge without a request and the merge handover look the same except for their buttons and one line of text (0205/C).

No verdict has been worked in yet, so no brief of 0205/B to 0205/D changes because of one.

## Docs

`docs` in BRAID.md: nothing is made untrue by mockups, so all are unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI help, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md. README.md names the Needs You lane; 0205/E changes that.

## For later items

None.

Needs the user: ui: the braid takes the Needs You lane away, and these pictures propose how the board then looks. Approve them, or say what to change; the three open choices are above.

## Impact

no impact outside its own code

## Verified

- The type check passes: `braid gate` (`npm run typecheck`: `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0.
- Each picture was looked at after the last change to the page: the six PNGs in `mockups/`.
- "Merge PR #N" without a request has no Merge button, and the handover has one: `mockups/3-panel.png`.
- The page header shows no count today: log 2026-12-30, "Found: today the page header has no…".

## Assumed or not checked

- assumed: the pictures are readable on a phone when zoomed; they are rendered at 2x, and were not opened on a phone.
- assumed: the mockups' look is close enough to the built board; they are drawn by hand after the demo board, not taken from its components.
