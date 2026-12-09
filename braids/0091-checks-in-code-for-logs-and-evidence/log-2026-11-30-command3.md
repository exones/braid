## 2026-11-30 23:47Z

Decided: process (cheap to reverse): an invalid evidence-from also refuses `braid accept`, naming BRAID.md, rather than falling back to 0091, which could silently check or skip the wrong items. A checkbox inside a code fence under ## Completion is an example, not a box, for the proof check (openBoxes is unchanged).

## 2026-11-30 23:47Z

Found: `braid check` errors feed the board's readiness (src/braids/readiness.ts), so another project already past braid 0091 with briefs lacking proof lines will read "not ready" after updating the CLI until it adds them or sets evidence-from. This repository checks clean.
