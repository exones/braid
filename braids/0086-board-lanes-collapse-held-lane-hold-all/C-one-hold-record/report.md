What changed: a deliberate hold now lives in one place, `.braid/pauses.json`, and everything that has to honour a hold reads it through one function, `holdsOf` in the new `src/braids/holds.ts`.

- The record: a hold can now carry optional `who` (`user`, `pm`, `coordinator`), `waitsFor` (free text) and `programme` (slug). Its words (`words`) and since-when (`at`) are unchanged. `by` keeps today's values: it is the kind of thread that recorded the hold, so `--by user` stores `who: user` with `by: coordinator` (or `by: pm` for a programme's hold). A `who` this version doesn't know is ignored; the record is still read as a hold.
- The CLI: `braid pause <n> --hold … [--waits-for …] [--by user|pm|coordinator]`, `braid pause --programme <slug> --hold … [--waits-for …] [--thread] [--by pm|user]` and `braid resume --programme <slug>`. A programme hold writes one record per open braid (a plan row with a braid that isn't `done` or `dropped`) in one locked write, tagged with the programme. A braid that already has its own hold keeps it. A limit record gets replaced, because a hold outlives a limit pause. `--thread` defaults to the plan's PM thread. The programme's go clears only the records tagged with that programme. The board's actions in 0086/E get four functions to call: `holdBraid`/`goBraid` and `holdProgramme`/`goProgramme`.
- One reader: `holdsOf(pauses, plans, now, released)` returns the holds in the records. It also returns the holds of an older plan (one that still says `hold:` or `state: held`): each open braid without a hold of its own reads as held by the PM. This fallback stays until 0086/H. It applies only while both of these are true:
  - no record is tagged with the plan's programme;
  - no Go for the programme came after the plan's `hold:` time.

  Two helpers build on it:
  - `withHolds` replaces `heldPauses` (now removed). It is what the board shows, and a hold wins over a limit record there.
  - `holdsAt` reads the file first, then applies `holdsOf`.
- The Go stamp: `goProgramme` (when it clears records or the plan's own hold still reads), `goBraid` when it releases a programme's last tagged hold, and `holdBraid` when a braid's own hold replaces it, write `programme:<slug>` with the time into `.braid/resumed.json`. A Go that lets go of nothing records nothing. That file already holds the hand-resume times, so there is no new store. After the stamp, the plan's own hold reads again only if its `hold:` time is newer. A plain `state: held` with no time never comes back.
- Who reads it:
  - The board's signals (`src/board/inputs.ts`, with `released` from `src/board/signals.ts`). Through them the lanes and cards, the nudge, the reminders, the wake's `live` check and `routeOf`'s `paused` flag all read holds this way.
  - The wake's `programmeHeld`, for the PM's `pm/<slug>` requests. It now reads through `withHolds` instead of the plan's `hold`/`state`. A held programme with no open braid (held before its first braid, or between braids) can't be covered by a record, so there the plan's own hold counts while it still reads under the same release-time rule (D100).
  - The steerer's step 3, the limit pause. This fixes yd2t: a hold set only in the plan now stops the pause.
  - The steerer's timer resume: the limit record of a held braid waits for the hold to go.
  - `braid pause --provider`: refused for a braid held by a record or only by its plan.
  - The wake's `pausedNow`, `braid resume --limit` (one braid and `--all`), the board's `resume` action, and the paused flag in `braid start` and `braid accept`.
- `braid resume <n>` on a braid its plan still holds (its own hold or a limit record) clears the record and says that the plan still holds the braid.
- `braid check --plan`: a plan with `hold:` or `state: held` now gets a warning that names `braid pause --programme`. It is not an error.
- New `readPlansSync` in `src/board/plans.ts`, so the synchronous CLI commands can read the plans.

Why: there were two sources of a hold, and they drifted. A hold set only in the plan let the board pause and resume that programme's braids (leftover 2026-11-22-yd2t). Idea 4bwm said to derive one source from the other, not to add a third. The review of this PR found one more gap: releasing a programme's tagged holds one by one brought the stale plan hold back over every braid. The Go stamp closes that gap.

How an older `braid` reads the new record:
- Its `valid()` (in 29a07573) checks only the keys it knows, so it ignores `who`, `waitsFor` and `programme`.
- It drops a record only when `by` is outside `coordinator`/`pm`/`board`, and a new record never is.
- The other checks a hold has to pass are unchanged: `reason: hold`, a non-empty `words`, `provider` and `resumeAt` null, `thread`, and an ISO `at`.

So an older `braid` reads the new record as a hold. Its writes keep the new fields, because `setPause`, `patchPauses` and `upgrade` copy the whole record. An older `markResumed` keeps the new `programme:` keys in `resumed.json`, and an older `resumedAt` reads only provider keys.

`test/holds.test.ts` holds a verbatim copy of the old `valid()`. It runs it on new-shape records written by the new CLI (a programme hold, a `--by user` hold with `waitsFor`) and on an older-shape record: all three read as holds. The new reader reads all three as well.

Validation:
- Focused tests pass in `test/holds.test.ts`, `programmes`, `board-nudge`, `board-steer`, `board-acting`, `board-wake`, `board-stop` and `pauses`. Among the new cases:
  - a programme hold recorded and cleared;
  - a braid's own hold survives the programme's go;
  - a limit record replaced by a programme hold;
  - the steerer neither pauses nor resumes a braid held only by its plan (yd2t), the same for a programme record, and after the go it pauses again;
  - `braid pause --provider` refused under a plan hold;
  - against a plan hold: `braid resume --limit` (one braid and `--all`), the board's `resume` action (a braid and a programme), `pausedNow`, and `pausedOrHeld` (start and accept). Each of these fails if its `holdsOf` use is removed;
  - a stale plan hold stays off after a Go, after the last single release and after a braid hold replaces the last tagged one, and a newer `hold:` reads again; a Go that changes nothing records no release;
  - a held programme with no open braid (before its first braid, between braids) keeps its `pm/<slug>` request unwoken;
  - a wake and a reminder are skipped under a plan hold and under a programme record; a nudge is skipped under a programme record;
  - the older-shape and new-shape records read, the old `valid()` check passes, and an unknown `who` is ignored;
  - the `check --plan` warning, and the `--by` and `--waits-for` usage errors.
- Gate (`npm run verify`): passes at this head, 1012 tests, 0 failed, about 21 minutes.

Docs updated:
- `docs/cli.md`: the commands table and Pauses.
- `docs/board.md`: Held in Programmes, and the "which board" note under the stop.
- `docs/braids-format.md`: the plan file's `hold`, `braid check --plan`, the pauses record's new fields, and the `programme:` keys of `resumed.json`.
- `docs/decisions.md`: new row D0086.1.
- The CLI help in `src/cli.ts` and the usage lines.

Decisions:
- `--by user` stores `by: coordinator`, or `by: pm` for a programme's hold. `by` stays the kind of thread that recorded the hold, so it is always one of the values older readers know.
- A plan's own hold is ignored once any record is tagged with that programme. After a Go for the programme, it is ignored unless its `hold:` time is newer than that Go. I chose a stamp over "never had tagged records" for three reasons:
  - it also lets `braid resume --programme` lift a hold that is only in the plan;
  - a PM that writes a fresh `hold:` still holds;
  - it needs no new file.
- On the board, a hold wins over a limit record, and the steerer and `braid resume --limit` leave that limit record waiting. This follows "a hold outlives a limit pause" (D90).
- A programme's open braids are taken from the plan's row states (not `done` or `dropped`), the same rule the old `heldPauses` used.
- An unknown `who` is ignored rather than dropping the record, so a later version's holder can't make this version lose the hold.
- The release stamp (`programme:<slug>` keys in `.braid/resumed.json`) is a stored-format addition. The PM approved it (bumpy-pebble-n0rl, A: "Approve the release key"): it is an additive key in an existing local state file, old and new readers keep or ignore it, and it is cheap to change later.

Open:
- The programme card's status line in `src/board/programme.ts` still reads the plan's `hold` for its words. It also shows the words when every open braid is held, which covers a recorded programme hold. Its UI wording is left to 0086/D and 0086/G.
- `braid resume --programme` on a damaged `pauses.json` says "no hold recorded" without naming the damage. `braid status` and the board already show the file's note. This is left as is.

For later items:
- 0086/H: the braid-pm skill should record a programme's hold with `braid pause --programme <slug> --hold "<words>" [--waits-for …]` and lift it with `braid resume --programme <slug>`, instead of writing `hold:`/`state: held` in the plan.
- 0086/E: call `holdBraid`/`goBraid` and `holdProgramme`/`goProgramme` from `src/braids/holds.ts`. Also settle what a Go tells agents that the board had paused for a limit: `holdProgramme` replaces their limit record, so after the Go there is no resume record for them.

Needs the user: none
