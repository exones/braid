## 2026-12-15 22:30Z checkpoint

Checkpoint: Mockups made (mockups/lanes.html, 4 PNGs) on demo-style data; waiting for the user's design verdict before building.

## 2026-12-15 22:40Z

Decided: (the user, request windy-potato-l0qj, 2026-12-15) "A: approve as shown": the mockups of mockups/lanes.html (desktop, Done filter, buttons, phone with up/down) are the design to build.

## 2026-12-15 23:26Z

Found: `msedge --headless --screenshot` against the running board never exits (the page keeps its /api/events stream open) and held a foreground call for 30 minutes. Screenshots of the board come from the preview tools (preview_open, preview_resize, preview_snapshot with save), with the side panels collapsed so the lanes have width.

## 2026-12-15 23:26Z

Decided: Start stays off Planned cards (a Planned braid is queued; a Queued one is started by its programme PM when a slot is free, though startOf and braid launch allow both). A Backlog card keeps today's Start action under the label Plan it, as in the mockup (review of 7b9f1c99, which found Start shown on Planned cards). The item's side panel keeps its Start. Cheap to reverse.
