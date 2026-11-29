# 0086/A report: mockups of lanes, holds, programmes, what is left and Long turn

## What changed

`mockups.html` in this folder: one self-contained page, light and dark (◐), on test data of two projects (`sample`, `api`, names from `src/board/demo.ts`). Drawn on today's board after the merge of braid 0084. No product code.

Frames: 1 six lanes at desktop width; 2 collapsed and opened lanes; 3 phone tabs; 4 Hold and Go on a braid; 5 Hold and Go on a programme; 6 Hold all and Go all; 7 programmes panel and closing a programme; 8 a forwarded request on a held braid; 9 chips, limits panel and `braid limits` as what is left; 10 Long turn.

## Design choices (drawn)

- Lane order: Needs You, To Review, Held, Working, To Do, Done. Held is sky, the colour holds and pauses have today.
- A lane collapses from its header (« in the corner) into a strip with dot, count and name; the choice is remembered in the browser. Phone tabs don't collapse.
- Held cards say who, since when, the reason, "waits for", and the replies. Deliberate holds and limit pauses sit under their own headings in the lane.
- The Hold button is on braids that have a thread (Needs You, To Review, Working), not on To Do or Done. Hold and Go on a braid each open one dialog.
- A braid moves to Held as soon as Hold is pressed; while threads still work, the card says "Holding" with their links.
- "Go sent" shows on the card until a thread works again.
- A programme's Go releases only the braids its hold stopped. A braid's own hold stays.
- Hold all: header button, confirm with reason and projects, progress per project, a banner while on; the board resumes and nudges nothing and Start is off. "All held" needs both: T3 shows no running thread of those braids, and the replies are shown beside it.
- Programmes panel: Needs you open; Working, Held / paused and Finished collapsed with counts. "Finished? Close it" has Close and Not yet.
- A forwarded request on a held or paused braid keeps its normal rank, carries a held (or paused) mark and says no push was sent.
- Chips: one line, `S 85% · W 20%`, a bar under each number that shrinks towards the tick. Only the window that is near or over turns amber or red.
- `braid limits`: `N% left   holds at M% left`, and `HOLDS` where it said `OVER`.
- Long turn: Needs You, amber, names the thread, the time on the turn, the usual limit and the start time, with the thread link. No push, no interrupt, no new buttons. Not shown on held or paused braids.

## Open questions for the user

Each is drawn as option A.

1. **A held braid that has a PR to merge or a question for you: which lane?** (you hold work for a restart and a question about it still waits)
   - A. Held, with the question or PR box and a held mark; it also stays in the Questions panel. (recommended: Needs You then means only what you can move now)
   - B. It stays in Needs You or To Review with a held mark.
2. **Which lanes are open the first time you see the new board?**
   - A. All except Done. (recommended)
   - B. Also Held collapsed.
   - C. Also Held and To Do collapsed.
3. **A braid paused for a provider limit, next to braids you hold on purpose: how should Held show it?** (a pause resumes by itself, a hold waits for Go)
   - A. In the Held lane under its own heading, "Paused for a limit". (recommended)
   - B. One mixed list, told apart only by the card's icon and text.
4. **Programmes panel: is the Working group collapsed by default?** (your idea of 2026-11-24 asked for collapsed; it hides running programmes behind a count)
   - A. Collapsed. (recommended)
   - B. Open, with only Held / paused and Finished collapsed.
5. **Provider chips: which layout for what is left?**
   - A. One line, `S 85% · W 20%`, a bar under each number (9a). (recommended)
   - B. Today's two rows with the numbers turned into what is left (9b).
6. **Go on a braid that a PM holds: what does your click do?**
   - A. Releases it and tells the PM and the coordinator. (recommended: you outrank the PM)
   - B. Asks the PM to release it.
7. **Go all after a Hold all: which holds does it release?**
   - A. Only those this Hold all made; earlier holds and limit pauses stay. (recommended)
   - B. Every held braid.
8. **Long turn: after how long is a turn flagged?** (the board flags a thread that may hang on a command)
   - A. Fixed limits: 45 min for a worker, reviewer or researcher turn, 20 min for a coordinator or PM turn. (recommended: predictable and simple)
   - B. A multiple of that thread's usual turn length, for example 3 times, and never under 20 min.
   - C. One limit for every thread, for example 60 min.
9. **Long turn: should it push to your phone?**
   - A. No push; it shows in Needs You. (recommended to start with)
   - B. One push when a turn is first flagged.

## Validation

- Rendered with T3's `html_preview`, light and dark; no console messages.
- Gate `npm run verify`, run once (1536 s, on a loaded machine): docs gate, typecheck and build passed; tests 993, pass 991, skipped 1, **fail 1**, so the gate exited 1. The failure is `test/reviews.test.ts:396` ("a finished record is not asked again…"): `EPERM … rename` of a temporary `.braid/reviews.json` on Windows. That file alone then passed 26 of 26. This strand changes no code. The gate box stays unticked; run the gate again before the PR.

## Docs

None affected: mockups only. `braid check` passes.

## Open

- Not drawn: the Long turn mark of a PM thread (it would sit on its programme card under Needs you), the programmes rail with the new groups, and the phone programmes strip.
- Long turn needs the start of a thread's running turn. The board's T3 read (`src/board/t3.ts`, `src/board/t3-mcp.ts`) shows none today by a text search; the build must read it from T3 or measure from the first refresh that saw the thread running.

For later items: Long turn (frame 10) is in no strand's brief yet; the coordinator assigns it to one (0086/D builds the lanes it needs).
For later items: `test/reviews.test.ts` can fail on Windows with `EPERM` when `src/braids/reviews.ts` renames its temporary file over `reviews.json` (seen once in a full gate run, passed alone).

Needs the user: the mockups' approval and the nine questions above.
