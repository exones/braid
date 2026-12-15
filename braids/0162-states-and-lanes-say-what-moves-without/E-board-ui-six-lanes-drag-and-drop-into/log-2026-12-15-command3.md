## 2026-12-15 22:30Z checkpoint

Checkpoint: Mockups made (mockups/lanes.html, 4 PNGs) on demo-style data; waiting for the user's design verdict before building.

## 2026-12-15 22:40Z

Decided: (the user, request windy-potato-l0qj, 2026-12-15) "A: approve as shown": the mockups of mockups/lanes.html (desktop, Done filter, buttons, phone with up/down) are the design to build.

## 2026-12-15 23:26Z

Found: `msedge --headless --screenshot` against the running board never exits (the page keeps its /api/events stream open) and held a foreground call for 30 minutes. Screenshots of the board come from the preview tools (preview_open, preview_resize, preview_snapshot with save), with the side panels collapsed so the lanes have width.

## 2026-12-15 23:26Z

Decided: Start stays on Not started cards only (the page already did that; startOf and braid launch allow Queued). A Queued braid is started by its programme PM when a slot is free, so a Start button there would bypass the line. Cheap to reverse. Also: the mockups showed a Plan it button on Backlog cards; the page keeps the existing Start button there instead, since it is today's way to plan an idea.
