# Background

The PM's goal message (2026-12-15), with the user's words quoted in the braid's Goal, and the user's answer "A. Recommended set" to request snowy-mango-qji7, recorded in the braid's "Already decided" 1 to 4.

What the board does today (read at planning, `main` at 51b82c82):

- `web/src/App.tsx`, `ProgrammeCard` and `ProgrammeNeed` / `OneNeed`: a programme card lists the PM's own requests, a stall, and every request of its braids (`asked(p)`: forwards and requests), each with its code chip, the blocks line, the lead and question, a `ContextBox` and its options.
- `web/src/App.tsx`, `NeedLine`: a braid card's request box in the lanes, with the same parts and the answer actions (`CardActions`).
- `web/src/Questions.tsx`: the Questions panel; `src/board/question-list.ts`: `RANKS`, `rankQuestions`, `splitQuestions` (ranked, then the folded FYIs), shared by the server and the page.
- `src/board/questions.ts`, `Question`: `id` (the item or `pm/<slug>`), `programme` (only for a programme's own request), `act`, `who` (`coordinator of 0009 …`, `PM of …, for 0004 …`), `blocks`, `rank`, `escalated`, `t3`, `since`, `age`, `context`, `options`.
- `src/board/filter.ts`: `?projects=` and `?programme=` in the address.
