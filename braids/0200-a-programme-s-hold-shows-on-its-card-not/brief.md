---
id: '0200'
title: "A programme's hold shows on its card, not above the board"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The board opens on the work, not on a wall of hold banners: a held programme says so on its own card, and is started again there.

## Start here

- `web/src/Hold.tsx`: `ProgrammeBanners` (one banner per held programme), `releaseRows`, `GoButton`, `sinceWords`.
- `web/src/App.tsx`: where `ProgrammeBanners` is rendered, beside `HoldAllBanner`; `ProgrammeHoldGo` (a held programme's card has no Release, because the banner has it); `ProgrammeCard` (its "⏸ On hold since …" line); `ProgrammeDetails` (the hold is part of one line near the end).
- `src/board/programme.ts`: `status` (the card's line: since when and the words) and `held` (`who`, `since`, `words`, `waitsFor`). The page already has every fact the banner shows.
- Tests: `test/board-switch-ui.test.ts` (the banner), `test/programme-switch.test.ts`, `test/held-lane.test.ts`.

The cause: D0180.9 gave each held programme a banner above the lanes. With four programmes held and long hold words, the banners fill the whole first screen of a phone, above the Board and Requests tabs. The programme's card already says most of it; it lacks who held it, what it waits for and the Release button.

## Change

1. The per-programme banners go. Nothing about one programme's hold stands above the lanes.
2. A held programme's card shows since when, by whom, the words and what it waits for. Long words are cut to two lines; a click or tap shows them all.
3. One button, two states: where a running programme's card has Hold (⏸), a held one has **Start** (▶), in the same place and size, with an accessible label and tooltip like Hold's ("Start: end the hold of <programme>"). It asks the same question first and sends the same request to the server as the banner's Release; the question's title and button say Start too. Never both at once, never neither on a programme that can be held or started. It is there in whichever section the card stands (also under "Needs you"), and not on a finished programme's card. While the start is under way the card says so. The commands (`braid release`) and the words in "Continue how?" keep their names.
4. The programme's details show the hold and the same Hold or Start button near the top, so they can be reached when the panel is folded to icons.
5. The Hold all banner and the one for a hold file that can't be read stay: they are about the whole board.
6. Marks on braid cards, "Continue how?" and the held line's heading in Queued stay as they are.
7. `docs/board.md` ("The banner", and the pictures that show it), D0180.9 in `docs/decisions.md` with a dated line in `docs/decisions-history.md`, the README if it names the banner, and the comments that say the banner has the Release.

No server or data change is expected. If one is needed, stop and say so.

Expected size: about 60 lines of code, most of it moved, and 60 of tests.

## Already decided

- The user, 2026-12-25: "I don't like that the whole first screen of the braid board is now long info about pausing. Idk if we need it at all given this info is on programme cards".
- The user, 2026-12-25, about programmes: "I think hold button should be replaced with start one when it's on hold".
- The PM, 2026-12-25: the banners go completely, instead of one short line ("4 programmes held"), because the panel's "Held / paused" heading already counts them. The button moves to the card, because the banner was its only place. A page change that is easy to take back, so pictures in the PR stand in for mockups.
- The PM, 2026-12-25: it starts after #809 (0097, The board never waits on git or t3) is in `main`, because both change `web/src/App.tsx`.

## Completion

- [x] With several programmes held, nothing about them stands above the lanes; the Hold all banner and the unreadable hold file's banner still do
  Proof: tests, and before and after pictures at phone and desktop width in the PR, on test data with made-up names.
- [x] A held programme's card and its details show since when, by whom, the words and what it waits for, and Start in the place of Hold, which asks first and sends the same request as Release did; after it, Hold is back
  Proof: tests, also for a card under "Needs you", a hold with no start time and a finished programme; pictures of the card with long words, cut and open.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [ ] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link.
- [x] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Merge `main` (#809 is in).
2. `Hold.tsx`: the banners go; `HeldNote` (the card's box, two-line clamp), `StartProgramme` (the Go button with Start's words and the release's body), a small store so every place says "Starting…".
3. `App.tsx`: the card's one button (Start or Hold), the hold row in the details, and the hold with Start in the phone's Programmes strip, which has no programme card.
4. Tests in `test/board-switch-ui.test.ts` (CI runs them), pictures from the demo board, docs, decision.

## Autonomy

The project default. No local tests, builds or gates beyond what the pictures need: CI stands in (the user, 2026-12-23: "Ci rule yes"). Don't install braid on this computer or touch the running board. Temporary rules for this computer: stop no process but your own, no scripts that list or watch all processes, no bursts of commands.
