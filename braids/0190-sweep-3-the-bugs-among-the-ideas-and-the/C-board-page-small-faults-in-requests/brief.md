---
id: '0190/C'
title: "Board page: small faults in requests, times and the sign-in link"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 30
---

## Goal

The board page shows when the PM will answer, how many questions wait, which questions come from a stale read and times in one format, wraps on a phone, and opens from the URL its own error names.

Expected size: 8 entries, about 8.7 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/C`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-12-06-xqn5(1), Long "blocks" line overflows the phone page (0.5h): `web/src/App.tsx`
- 2026-12-06-xqn5(5), Board URL opened in its tab shows an error (1h): `web/src/api.ts`, `web/src/App.tsx`, `src/board/route.ts`
- 2026-11-27-or4x(2), Mark questions that come from a stale read (2h): `web/src/Questions.tsx`
- 2026-12-07-7jwr(2), Times shown in different formats across the board (1.5h): `web/src/App.tsx`, `web/src/Questions.tsx`
- 2026-12-22-ruls(1), Show when the PM expects to answer (1.5h): `src/board/pm.ts`, `web/src/App.tsx`
- 2026-12-22-ruls(2), Say "just now" instead of "0 min ago" (0.5h): `src/board/pm.ts`
- 2026-11-29-meog(1), Card shows only the newest question to the PM (1.5h): `src/board/model.ts`, `src/board/pm.ts`, `web/src/App.tsx`
- 2026-12-22-dupg, Demo error still names the old status words (0.2h): `src/board/demo.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: the shared date and time helper this adds, used by the page's cards, dialogs and Questions panel.

## Already decided

- Starts: At once.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- No new layout, so no `ui` label: screenshots of each change at desktop width and 390 px go in the item's `run/` folder, taken on the demo board only.
- xqn5(5): the token from the hash is stored and removed from the address at once, as the first load does, and never shown or logged.
- 0187/D (Board leftovers) holds web/src/Hold.tsx, HoldAll.tsx and MetricsTrace.tsx: stay out of them.
- 0097/D (The board's event loop never blocks) merges later across src/board/: keep the hunks there small.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 8 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- New `src/board/time.ts`: `clock` (moved from `pause.ts`, re-exported there) and `ageOf`; the page's cards, dialogs and Questions panel use it (7jwr(2)).
- `route.ts` reads a `#token=` hash as the bare board and `tokenOfHash` extracts it; `api.ts` also takes it on `hashchange` (xqn5(5)).
- `BlockLine` wraps its list, only the pill stays unbroken (xqn5(1)).
- `pmLine` carries `eta` while it is ahead, and the card and details show it; `viaNote` says "just now" (ruls(1), ruls(2)).
- `PmLine.more` counts the other requests with the PM, the braid card's across strands; card and details show "+N more" (meog(1)).
- Questions rows and opened cards of a project whose read failed get a dashed edge and the age of the read (or4x(2)).
- The demo's sample error is built from `STATUSES` (dupg).
- Screenshots: headless browser on `braid board --demo` with a scratch home and its own port; states the demo lacks are injected into the page's replies.
