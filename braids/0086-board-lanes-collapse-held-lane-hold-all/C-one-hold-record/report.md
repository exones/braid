What changed: a deliberate hold now lives in one place, `.braid/pauses.json`, and everything that has to honour a hold reads it through one function, `holdsOf` in the new `src/braids/holds.ts`.

- The record: a hold can now carry optional `who` (`user`, `pm`, `coordinator`), `waitsFor` (free text) and `programme` (slug). Its words (`words`) and since-when (`at`) are unchanged. `by` keeps today's values: it is the kind of thread that recorded the hold, so `--by user` stores `who: user` with `by: coordinator` (or `by: pm` for a programme's hold).
- The CLI: `braid pause <n> --hold … [--waits-for …] [--by user|pm|coordinator]`, `braid pause --programme <slug> --hold … [--waits-for …] [--thread] [--by pm|user]` and `braid resume --programme <slug>`. A programme hold writes one record per open braid (a plan row with a braid that isn't `done` or `dropped`) in one locked write, tagged with the programme. A braid that already has its own hold keeps it. A limit record gets replaced, because a hold outlives a limit pause. `--thread` defaults to the plan's PM thread. The programme's go clears only the records tagged with that programme. The board's actions in 0086/E get four functions to call: `holdBraid`/`goBraid` and `holdProgramme`/`goProgramme`.
- One reader: `holdsOf(pauses, plans)` returns the holds in the records. For a plan that still says `hold:` or `state: held` and has no record tagged with its programme, it also returns each open braid without a hold of its own, as held by the PM (this is the fallback until 0086/H). Two helpers build on it:
  - `withHolds` replaces `heldPauses` (now removed). It is what the board shows, and a hold wins over a limit record there.
  - `holdsAt` reads the file first, then applies `holdsOf`.
- Who reads it:
  - The board's signals (`src/board/inputs.ts`). Through them the lanes and cards, the nudge, the reminders, the wake's `live` check and `routeOf`'s `paused` flag all read holds this way.
  - The steerer's step 3, the limit pause. This fixes yd2t: a hold set only in the plan now stops the pause.
  - The steerer's timer resume: the limit record of a held braid waits for the hold to go.
  - The wake's `pausedNow`, `braid resume --limit` (one braid and `--all`), the board's `resume` action, and the paused flag in `braid start` and `braid accept`.
- `braid check --plan`: a plan with `hold:` or `state: held` now gets a warning that names `braid pause --programme`. It is not an error.
- New `readPlansSync` in `src/board/plans.ts`, so the synchronous CLI commands can read the plans.

Why: there were two sources of a hold, and they drifted. A hold set only in the plan let the board pause and resume that programme's braids (leftover 2026-11-22-yd2t). Idea 4bwm said to derive one source from the other, not to add a third.

How an older `braid` reads the new record: its `valid()` (in 29a07573) checks only the keys it knows, so it ignores `who`, `waitsFor` and `programme`. It drops a record only when `by` is outside `coordinator`/`pm`/`board`, and a new record never is. The other checks a hold has to pass are unchanged: `reason: hold`, a non-empty `words`, `provider` and `resumeAt` null, `thread`, and an ISO `at`. So it reads the record as a hold. Its writes keep the new fields, because `setPause`, `patchPauses` and `upgrade` copy the whole record. `test/holds.test.ts` holds a verbatim copy of the old `valid()` and runs it on new-shape records written by the new CLI (a programme hold, a `--by user` hold with `waitsFor`) and on an older-shape record: all three read as holds. The new reader reads all three as well. It leaves out a record with an unknown `who`, with a note.

Validation:
- Focused tests: 80 of 80 pass in `test/holds.test.ts`, `test/programmes.test.ts`, `test/board-nudge.test.ts`, `test/board-steer.test.ts` and `test/pauses.test.ts`. The new cases:
  - a programme hold recorded and cleared;
  - a braid's own hold survives the programme's go;
  - a limit record replaced by a programme hold;
  - the steerer neither pauses nor resumes a braid held only by its plan (yd2t), the same for a programme record, and after the go it pauses again;
  - a wake and a reminder are skipped under a plan hold and under a programme record;
  - a nudge is skipped under a programme record;
  - the older-shape and new-shape records read, and the old `valid()` check passes;
  - the `check --plan` warning;
  - the `--by` and `--waits-for` usage errors.
- Gate (`npm run verify`): passes, 1001 tests, 0 failed, about 16 minutes. The first run failed two tests in `test/board-acting.test.ts`: their snapshots have no `sig`, and the steerer's new plan read threw on that. The steerer now reads the plans defensively, and the rerun was green.

Docs updated:
- `docs/cli.md`: the commands table and Pauses.
- `docs/board.md`: Held in Programmes, and the "which board" note under the stop.
- `docs/braids-format.md`: the plan file's `hold`, `braid check --plan`, and the pauses record's new fields.
- `docs/decisions.md`: new row D0086.1.
- The CLI help in `src/cli.ts` and the usage lines.

Decisions:
- `--by user` stores `by: coordinator`, or `by: pm` for a programme's hold. `by` stays the kind of thread that recorded the hold, so it is always one of the values older readers know.
- A plan's own hold is ignored once any record is tagged with that programme. The records become the truth as soon as the PM uses `--programme`.
- On the board, a hold wins over a limit record, and the steerer and `braid resume --limit` leave that limit record waiting. This follows "a hold outlives a limit pause" (D90).
- A programme's open braids are taken from the plan's row states (not `done` or `dropped`), the same rule the old `heldPauses` used.

Open:
- The programme card's status line in `src/board/programme.ts` still reads the plan's `hold` for its words. It also shows the words when every open braid is held, which covers a recorded programme hold. Its UI wording is left to 0086/D and 0086/G.
- `braid resume --programme` on a plan that still says held tells you so, because that reads as a hold again. 0086/H stops the PM from writing `hold:` in the plan.

For later items: 0086/H — the braid-pm skill should record a programme's hold with `braid pause --programme <slug> --hold "<words>" [--waits-for …]` and lift it with `braid resume --programme <slug>` instead of writing `hold:`/`state: held` in the plan. 0086/E — call `holdBraid`/`goBraid` and `holdProgramme`/`goProgramme` from `src/braids/holds.ts`.
Needs the user: none
