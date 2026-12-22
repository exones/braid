---
id: '0132/F'
title: "The Metrics page: Overview, By braid, Thread trace"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0132/E']
order: 60
---

## Goal

The board's Metrics page grows to three of the four dashboards the user saw in the mockups: Overview (tiles and usage per day by role, with change markers), By braid (split by role, per strand, fix rounds, cold re-reads, drilling down to strands and threads), Thread trace (call by call: cost split into cache read, uncached, cache write and output; context size on its own chart on the same time axis; idle gaps past the TTL; hand-off, fresh session and compaction markers).

Expected size: about 900 lines in 10 files.

## Start here

- The mockups the user saw (the PM's artifact `metrics-mockups.html` for 0132; ask the coordinator for a copy), sections 1 to 3: the layout, the colours, the tooltips.
- 0132/B's Metrics page and API; 0132/E's metrics.
- `web/src/`: the board's components and palette.

## Change

- The Overview, By braid and Thread trace views, with programme, range, compare-with and provider filters; change markers come from events (0132/D) and a small `braid trace mark "<label>"` for the user's own markers.

## Already decided

- The views follow the mockups; any deviation is named with its reason in report.md. No new mockup round: the final screens on the user's real data go in the report and the coordinator's recap.

## Plan

- No schema change. Server: `src/board/metrics-page.ts` (the tiles from the same metric functions `braid stats --metric` runs, the markers, the By braid rows and drill, the call-by-call trace), `src/board/metrics.ts` (the endpoints `/api/metrics`, `/api/metrics/drill`, `/api/metrics/trace`), the address in `src/board/route.ts`, a provider and thread filter in `readEffective`, and `braid trace mark` (an event `mark:<label>`: no new column).
- Web: `Metrics.tsx` (page, filters, Overview), `MetricsBraids.tsx`, `MetricsTrace.tsx`, `MetricsKit.tsx`; the mockups' colour tokens as CSS variables with a dark set; the charts scroll sideways on a phone.
- Proof: fixture tests (a trace with an idle gap and a hand-off, the tiles against `braid stats --metric`, By braid, mark, the address); live on a copy of the user's database (VACUUM INTO), the final screens and the tile-against-CLI figures under `run/`.

## Completion

- [x] Overview, By braid and Thread trace show the user's real data as the mockups lay out
  Proof: final screens on the user's data in report.md; each tile's number equal to the matching `braid stats` figure.
- [x] Thread trace shows a known cold re-read and a hand-off where they happened
  Proof: a fixture thread with an idle gap past the TTL and a hand-off renders the red band and the marker (component or API test); on real data, one coordinator thread with its gaps named.
- [x] The page works on a phone width and in both themes
  Proof: screens at phone width, light and dark, in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
