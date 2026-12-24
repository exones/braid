---
id: '0135/B'
title: "The pace on the board"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0135/A']
order: 20
---

## Goal

The user sees the pace where they already look: the board shows each provider window as T3's pace bar (usage left shrinking from the right, a marker for the time left, on pace when the marker is at or left of the bar's end), with the provider's slots, and what the scheduler decided or would decide. This strand starts with mockups on realistic test data; the user approves them before anything is built (converge loop). The mockups also fix the words 0135/C uses for queued items.

Expected size: about 650 lines in 8 files, plus the mockups.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/brief.md`: the braid's decisions (pace against the threshold, bands, slots, held is not queued).
- `src/board/limits.ts`, `src/board/limits-view.ts` and the limits chips and panel in the page: the board's current "what is left" view (0086/B) the bar extends.
- `docs/board.md`, "Provider limits" and "Programmes": what the page shows today.
- `docs/design/board-mockups/`: the approved mockups' style; `braid board --demo` (`src/board/demo.ts`): the sample data the new screens extend.
- 0135/A's `braid pace --json`: the data the page reads.

## Change

- Mockups (HTML, on the demo's data, in `docs/design/board-mockups/`): (1) the pace bar per provider window, in the limits chip and in the panel, with budget used, time left, gap and band, and the slots (in use, free, queued); (2) the recent decisions (slot moves with their gap; launches granted, would-queue, queued); (3) a queued card: "queued · pace · 3rd in line · waiting 2 h" and its panel line, next to a held card, so the two never look alike; (4) the one ranked list of programmes across all projects, which the user sets on the board (move up and down; a new programme at the bottom), and each programme's braids in their order; (5) the mode (shadow, on, off) and the no-board case; (6) the plan's queue line (0171, braids waiting for the PM) next to the pace queue (launches waiting for a slot), named so the two never read as one; (7) **how the pacing slows and stops the work, step by step** (the user, 2026-12-22, salty-rabbit-02vn, point 2): one provider through a day as a sequence of board states, following the braid's "What happens when" table: on pace; over pace (fewer slots, a new launch waiting for a slot, running agents finishing); far over (down to one worker, and zero on a second machine with `floor 0`, Q1); at the threshold (the existing pause, with the machine-wide threshold shown); the reset (the bar full, slots growing again); and the switches: `braid pace shadow` (shows only, "would wait") and `braid pace off` (no bar, braid as before), each with one line of what it changes. Plain words a user reads without the design: what braid does, what you see, what you can do. Then stop for the user's verdict.
- From the spike (the braid's S9, S11; 0135/F cases 3, 8, 10, 12, 13): the mockups also show the reading's age and "frozen" past `pace-stale`, each waiting item's provider and band, the oldest wait, and the unslotted share; the two waits are named "waiting for the PM" and "waiting for a slot", never "queued" for both; the bar ends at the aim, with the threshold marked beyond it.
- After approval: `/api/board` and `/api/all` carry the pace per provider; the page draws the bar, the slots and the recent decisions; the demo shows a provider under, on and over pace and one considerably over.
- Shared: the limits chip and panel (every project's board page).

## Already decided

- The braid's decisions 1 to 4 and 13: the bar's full length is the threshold; held and queued never look alike.
- The board only shows; it changes no scheduler state in this strand (no buttons that rank or grant). The ranking control is in the mockups; 0135/C builds its action.
- The queued card's words are fixed here and used by 0135/C.

## Out of scope

- Queued cards on real data (0135/C makes items queued); here they exist in the mockups and the demo only.

## Plan

1. Mockups first (converge loop): `docs/design/board-mockups/pace-*.html` with shared `pace.css` and `pace.js`, the walk-through (`pace-walkthrough.html`) first. Stop for the user's verdict.
2. After approval and 0135/A's merge: the page and `/api/board`, `/api/all`, the demo, tests and docs, as under Change.

## Completion

- [x] Mockups of the views above on the demo's data, the step-by-step walk-through (7) included, approved by the user before building
  Proof: the mockup files in the PR and the user's approval recorded in the item's log (converge loop).
- [x] The board shows each provider window's pace bar with its band and the provider's slots, matching `braid pace` at the same refresh
  Proof: a view test comparing the page's numbers with `braid pace --json` for the demo's four providers; screenshots of the built page on the demo and on the user's board in report.md. The screenshot on the user's board is taken in the PM's live check.
- [x] The recent scheduler decisions show in the pace panel, newest first, in shadow mode labelled as would-be
  Proof: a view test on a fixed decision list (shadow and on); a screenshot.
- [x] The built page shows the walk-through's states as approved: a demo provider in each of on pace, over pace with a waiting launch, far over at one slot, paused at the threshold, and after the reset; and the mode in shadow and off
  Proof: a view test per state on the demo's data; screenshots of each in report.md next to its mockup.
- [x] A queued item and a held item never share a look or a lane note
  Proof: a view test on a demo braid that is both queued and held (it shows held only) and one only queued.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
