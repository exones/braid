## 2026-12-06 21:32Z

Decided: The Sprinters section sits inside the programme's card, under its status line, collapsed to one line (⚡ Sprinters and the count, plus an amber "1 waits for your merge" when one does), and again under the Plan table in the programme's details; on the phone the strip's programme line gains "⚡ 3, 1 to merge". Rows sort waiting for merge, running, done today. Alternative was a separate group in the panel beside Working/Held, rejected because sprinters belong to one programme and the panel lists programmes. Pending the user's verdict on the mockup.

## 2026-12-06 21:32Z checkpoint

checkpoint: Done: mockup docs/design/board-mockups/sprinters.html (+ sprinters.png), plan in the brief. Next: on the user's verdict, the shared programme helper and the non-UI changes, then the section. Open: none.

## 2026-12-06 21:41Z

Decided: The user approved the Sprinters section mockup with one change: "use the 🏃 icon (the sprinter role's sign in thread titles) instead of ⚡ everywhere (panel, details, phone strip; update the mockup to match)". Building it as mocked with 🏃.

## 2026-12-06 21:48Z

Measured: test/sprinters.test.ts against the old src (fc2409b7, rebuilt): 6 of 9 fail (stall/reminder/forward/whoLine/hold reach, the programme's braids, the CLI plans and trace map, ask/handover --to pm, pause --programme, the clean retention); the 3 that pass test only the new helper module, left in dist. With the change: 9 of 9 pass.
