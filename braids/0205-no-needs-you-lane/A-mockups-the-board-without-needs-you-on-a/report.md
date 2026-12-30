# 0205/A Mockups: the board without Needs You

## What changed and why

The braid removes the Needs You lane. Before anything is built, the user has to see and approve how the board looks without it. This strand adds `mockups/board.html` (one self-contained page on made-up data) and one picture per frame. No product code.

The user approved the pictures on 2026-12-30 (brown-rabbit-r608): "A. Approve, all three as recommended". The page marks way A as approved and way B as not chosen.

| Picture (in `mockups/`) | What it shows |
| --- | --- |
| `1-board-desktop.png` | The whole board on a desktop: no lane, cards in their real lanes with the two marks, "8 for you" in the header and in the Questions panel. |
| `2-cards.png` | One card of each kind: waits for you (one question; 2 of 3 strands), the question is with the PM, something broke (PM told; in your Questions; left by you), both at once, and broke beside 0204's "came back". |
| `3-panel.png` | The panel: two decisions, a handover with Merge, "Merge PR #91" without a request (only Open PR and Open thread), an opened checks alarm with Open thread, Open PR and Leave it, a stall, a weekly limit, a silent PM. |
| `4-panel-empty.png` | Nothing waits for you while two alarms are still with agents. |
| `5-programmes.png` | The programmes panel: the count in parts (5 + 2 + 1 without a programme = 8), a silent PM, and the phone's folded strip. |
| `6-phone.png` | 360 wide: the board without the Needs You tab, and Requests from its top: the questions folded, then an alarm open. |

## The verdicts, where they went and what they change

The one verdict, "A. Approve, all three as recommended", covers the three choices and the pictures as drawn. All of it is in `mockups/` (page labels and pictures) and in the log. The briefs below are for the coordinator to edit.

| Verdict | Where in the pictures | Changes in the briefs |
| --- | --- | --- |
| The quiet red mark: a red bar and red words, no red box or card edge | `2-cards.png`, A | 0205/D, "The two marks": name this look. A left alarm keeps a grey line "you left it at 13:05" (0205/C says the card keeps its mark; 0205/D draws it). |
| The alarms in their own group "Something broke" below the questions | `3-panel.png`, A; `6-phone.png` | 0205/C, "Rows that aren't questions": the alarms, the weekly limit and the silent PM stand in this group, not among the programmes' groups. The merge rows stay with the questions. |
| "With agents: N" when nothing waits for the user | `4-panel-empty.png`, A | 0205/C gets a new item: with nothing for the user, the panel lists the alarms agents still have (what, since when, who was told, when it comes to the user). They are not counted and not pushed. The braid's brief does not have it. Its data is 0205/B's function for an alarm. |

Settled by the approved pictures, beyond the three choices:

- 0205/D: the page header gets a chip "8 for you" (today it has no count).
- 0205/D: "the question is with the PM" keeps today's quiet line and gets no mark.
- 0205/C: a merge row without a request has Open PR and Open thread and the line "Accepted, not merged. No request is open."; a handover keeps Merge.
- 0205/B: none of the verdicts changes it. Its card line is drawn as its brief words it, with "the PM is next, at 14:27" for the next step.

## Docs

`docs` in BRAID.md: nothing is made untrue by mockups, so all are unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, the CLI help, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md. README.md names the Needs You lane; 0205/E changes that.

## For later items

None.

Needs the user: none

## Impact

no impact outside its own code

## Verified

- The type check passes: `braid gate` (`npm run typecheck`: `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0.
- Each picture was looked at after the last change to the page: the six PNGs in `mockups/`.
- "Merge PR #N" without a request has no Merge button, and the handover has one: `mockups/3-panel.png`.
- The page header shows no count today: log 2026-12-30, "Found: today the page header has no…".
- The user's verdict is quoted in the log: 2026-12-30, "Decided: the user approved the mockups…".

## Assumed or not checked

- assumed: the pictures are readable on a phone when zoomed; they are rendered at 2x, and were not opened on a phone.
- assumed: the mockups' look is close enough to the built board; they are drawn by hand after the demo board, not taken from its components.
