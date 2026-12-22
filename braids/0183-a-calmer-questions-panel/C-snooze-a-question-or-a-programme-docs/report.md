# 0183/C: Snooze a question or a programme; docs and the PM skill

## What changed

- **The record** (`src/braids/snooze.ts`, `src/braids/snoozes.ts`): `snoozes/<code>.json` and `snoozes/pm-<slug>.json` on `braid-requests`. Events are only ever added: a snooze until an ISO time, a bring-back (`until: null`) or the board's `told` record. The newest user event counts. `snoozes` joins `REQUESTS.folders`, and its merge keeps both sides' events. A file that can't be read, or comes from a newer braid, counts as no snooze. The pure rules are `snoozeOf` and `backOf`:
  - the later of the question's and the programme's ends counts;
  - a bring-back newer than the programme's snooze frees that one question;
  - "back from snooze" is the end of a snooze that ran out by its time.

  Also in the pure module: the menu's times (09:00 local; next week is the next Monday) and `--until` parsing with its refusals.
- **One reader for the board** (`src/board/snoozed.ts`). `snoozedNow` and `backNow` are read once per refresh, primed like the holds. Every reader asks them:
  - The card's asks leave a snoozed request out of the lane and the needs, but keep it as asked, so the card shows no stall. Its badge reads "question snoozed until …".
  - A braid waiting on a snoozed question takes no slot while nothing of it is busy.
  - The programme's asks and forwards leave it out. The programme gets a **Snoozed** section, and its PM isn't marked stalled, nudged or marked for a long turn.
  - The Questions panel puts it in a folded **Snoozed** group (snoozed beats Not active), out of every count and chip. A returning question shows at the top, marked "↺ back from snooze".
  - Reminders skip a request the user snoozed.
- **The asker is told once** (`src/board/snoozetell.ts`, a wake step), in the brief's words. The PM gets it too when it forwarded the question. A programme's snooze is told to its PM and to each other asking thread. A T3 approval's thread gets nothing, and nothing is sent when a snooze ends or is lifted. The board sends first, then records a `told` event.
- **Commands.** `braid snooze <name>|<code>|pm/<slug> --until <when>` and `--lift` (`src/commands/snooze.ts`). The board's `snooze` action is the nineteenth action. `braid ask`, `braid handover` and `braid forward` print `pm/<slug> is snoozed by the user until …` while the programme is snoozed (`src/commands/snoozed-line.ts`). The CLI help has the new line.
- **The page** (`web/src/Snooze.tsx`, `Questions.tsx`, `App.tsx`, `api.ts`):
  - ⏰ and its menu on a question's line and on a programme's card (frames 5 and 7). The menu offers Tomorrow, In 3 days, Next week and Pick a date…, with a note for each kind.
  - The Snoozed group with Bring back, and a snoozed programme's card line.
  - The card badge.
  - On the phone, "⏰ Snooze…" opens a bottom sheet (frame 8).
- **The demo** has a snoozed question, a merge request, a T3 approval, a programme (`release-notes`) and a question back from a snooze.
- **Docs, the decisions record and the braid-pm paragraph**: see below.

Size: 1068 lines in `src/` and `web/` (22 files), 511 in tests (5 files) and 75 in docs. That is past the brief's ~900 in 18 files. The page work (Snooze.tsx, about 220 lines) and the demo account for most of the difference.

## Why

The user can't answer some questions until later (decisions 12 to 16 and 19 of 0183). A snooze takes such a question out of the way without answering or withdrawing it, and the asking agent is told so that it stops asking.

## Decisions (logged as `Decided:` in the log)

- Reminders skip only a request the user snoozed itself. A programme's snooze leaves the agents' waits on each other reminded: those waits never reach the user.
- A snoozed question still counts as asked on its card: no stall, no `checks failed`, as for an open one. The demo's snoozed question moved off the demo's failing-checks strand so that the demo still shows every alarm.
- Pushes have no snooze check of their own: no card or programme lists a snoozed question, so no push is built for it. A second check would have been dead code (removing it changed no test).
- A braid takes no slot while any of its questions is snoozed and nothing of it is busy.
- A snoozed programme with a question brought back alone shows in Needs you.

## Validation

- The worker gate on an explicit set (below). Tests that fail when their check is removed from the built code, one check at a time (log, `Found:`).
- A two-board run on two clones of a temporary test repository (`run/two-boards.mjs`, `run/two-boards.out`).
- Desktop and phone screenshots of the demo board.

### Failure modes and their tests

| Failure mode | Test |
| --- | --- |
| A file that can't be read, or comes from a newer version, shows the question | `test/snooze.test.ts`: "the snooze file: … bad JSON, another file's name or a newer version read as nothing"; "an older braid's write keeps snoozes/; a file that can't be read, or a newer braid's, is left out" |
| Two devices offline: both events kept, the newest counts | `test/snooze.test.ts`: "two devices: both events are kept …"; "two devices offline: both events are kept and the newest counts on both" |
| An older braid writes afterwards: `snoozes/` survives | `test/snooze.test.ts`: "an older braid's write keeps snoozes/ …" |
| Answered, withdrawn or merged while snoozed: closes as usual, nothing comes back | `test/snooze-readers.test.ts`: "… a closed question doesn't come back" |
| A message fails or the board restarts: sent again, never twice | `test/snooze.test.ts`: "the board tells the asker once: a failed send is tried again, a restarted board sends nothing new, a second board reads the told"; "… when the told record fails: kept in memory, recorded at the next refresh without sending" |
| A snooze ends while the board is off: back and pushed once at the next refresh | `test/snooze-readers.test.ts`: "a snoozed question is in no reader, and back in each once its time passed …"; "pushes: … its return pushes once" (the end is read from the clock, so a board that was off reads it at its first refresh) |
| A snoozed programme gets a new question, a forward, an escalation and a T3 approval: all snoozed | `test/snooze-readers.test.ts`: "a programme's snooze covers its own questions, its braids', a forward, an escalation, a T3 approval and later ones; bring back lifts one alone" |
| A question brought back out of a snoozed programme stays visible until the programme is snoozed anew | the same test ("brought back alone", "snoozed anew") |
| A PM idle because all its questions are snoozed is not nudged and doesn't read stalled | `test/board-nudge.test.ts`: "0183/C: a PM idle because the programme or all its questions are snoozed is not nudged and doesn't read stalled" |

Also covered:

- Reminders: `test/board-remind.test.ts`, "0183/C: a request the user snoozed reminds nobody …".
- Times over a weekend and a clock change (Europe/Berlin, 23 to 26 Oct 2026): `test/snooze.test.ts`, "the menu's times are 09:00 local …" and "braid snooze's --until …".
- Who is told: "who is told: the asker; the PM too …".
- CLI, action and ask/forward line: "braid snooze: …", "the board's snooze action: …" and "braid ask and forward … say when the programme is snoozed".

## Docs

- Updated:
  - `docs/board.md`: a new "Snooze" section with screenshots. It also covers the Reminders, Nudges, Long turn ("Not marked") and Notifications ("Nothing else pushes") sections, the programmes panel's five groups and the Snoozed section, N running (slots), the action count (nineteen, `snooze`) and the Demo section.
  - `docs/cli.md`: the `braid snooze` row and a "Snooze" section, plus the snoozed line on `braid ask`, `braid forward` and `braid handover`.
  - `docs/braids-format.md`: a "Snoozes" section.
  - `docs/decisions.md`: D0183.7 to D0183.10.
  - `docs/roadmap.md`: the 0082 line now says the panel is left of the lanes, and there is a new 0183 line.
  - `README.md`: the board image's alt text, and snooze in the board bullet.
  - `docs/getting-started.md`: snooze beside dismiss.
  - The CLI help (`src/cli.ts`).
- Screenshots replaced: the panel now shows on the left in `docs/design/board-screenshots/31-board.png`, `docs/images/board.png` (the README's) and `130-questions-{owner,kind,urgency,none,filtered,expanded}.png`. New: `180-snooze-menu.png`, `181-snoozed-group.png`, `182-snoozed-programme-and-badge.png`, `183-phone-snoozed-group.png` and `184-phone-snooze-sheet.png`.
- Checked and unchanged: `docs/development.md`, `docs/autonomy.md` and `docs/agents-md.md`. Snooze touches none of them.
- The search for "right of the lanes", "624" and "1600" in the current docs:
  - `docs/decisions.md` D118 and D0183.4, and `docs/decisions-history.md`: history.
  - One row of `docs/board.md`'s width table names a **1600** px window. That is 0183/B's measurement of the left panel at that window width, not the old 1600 px rule. I left it, because it is a measured value.
  - The roadmap's "right of the lanes" is gone.
- Older screenshots of other features still show the panel on the right (`32-board-expanded`, `33-board-details-off`, `91-paused-board`, `150-programme-chips-desktop` and others). Their captions don't describe where the panel is, so I left them.

## The skill diff (`.agents/skills/`)

Only the "Your own question" paragraph of `.agents/skills/braid-pm/SKILL.md` changed:

```diff
-**Your own question** (product-shaping questions while taking the goal, a replanning choice) opens a request on the board: `braid ask pm/<slug> "<text>" --thread <your thread id> --context-file -` about the whole programme, or `braid ask <number> "<text>" --by pm --thread <your thread id> --context-file -` about one braid. One request per question; …
+**Your own question** (product-shaping questions while taking the goal, a replanning choice) opens a request on the board: `braid ask <number>|<number>/<letter> "<text>" --by pm --thread <your thread id> --context-file -` about one braid or strand, or `braid ask pm/<slug> "<text>" --thread <your thread id> --context-file -` about the whole programme, with `--about <row>` when it is about a plan row that has no braid yet. A number only in the text links nothing: the user can't filter by it, and it doesn't fold away while that braid is held or queued. Add `--before-start` when the braid can't start without the answer; it then stays visible. One request per question; …
```

The user merges the PR that brings this change into `main`.

## The gate

`npm run verify -- -Tests <set>` passed: 582 tests, 0 failed, 7 min 54 s; the docs gate and typecheck also passed. The test picker suggested every test, because `src/cli.ts` and the page are shared or unclassified. Following BRAID.md, I ran an explicit set instead of the full suite:

- The new tests: `snooze` and `snooze-readers`.
- The tests that read the changed board readers, pushes, reminders, nudges, programmes and demo: `board-remind`, `board-nudge`, `board-questions`, `board-not-active`, `long-turn`, `lanes`, `held-lane`, `board-requests`, `board-no-false-stalls`, `board-merge`, `board-limits`, `board-failure`, `board-background-work`, `board-address`, `board-actions`, `board-acknowledge-dismiss`, `t3`, `states`, `sprinters`, `board-tailnet`, `board-t3-requests`, `pauses`, `notify`, `notify-rule`, `board-steer`, `board-start`, `board-sprinter`, `board-several-requests`, `board-service` and `marks`.
- The request record and commands: `requests-options`, `request-gaps`, `programmes`, `programme-close`, `pm-requests`, `pm-asks`, `hold-record`, `requests-record` and `requests`.
- The CLI's command list: `cli`.

CI's first run failed on two guard tests that weren't in the set: `board-hold-go` (`board/snoozetell.ts` sends with `thread send`, so it now appears in the list of named senders; it sends only the snooze message, never hold, go, pause or limit-resume text) and `git-pin` (`snooze.test.ts` now imports the pin first). A second gate run on the guard tests (`board-hold-go`, `git-pin`, `clean-guards`) and `snooze` passed: 51 tests, 0 failed, 3 min 19 s.

CI runs the rest.

## Open

- Two boards whose refreshes fall in the same seconds may both send the snooze message before either one's `told` record reaches the other. The wake has the same gap. The two-board run sent no messages, because the teller runs only in `braid board`'s own wake steps, not in `startBoard`.
- No CI run on the braid branch yet: see the PR's checks.

For later items: none.

Needs the user: none.

## Impact

- components:
  - the `braid` CLI: the new `braid snooze`; the snoozed line on `braid ask`, `braid handover` and `braid forward`; the help.
  - the board: the readers in model.ts, programme.ts, questions.ts and question-list.ts; reminders in remind.ts; the push quiet set in message.ts (comment only); the new wake step and `snooze` action; the page and the demo.
  - the skills: the braid-pm paragraph.
  - the record branch `braid-requests`: the new `snoozes/` folder in `REQUESTS.folders` and its merge.

  Searched with Grep for callers of `asksOf`, `runs`, `isActive`, `splitActive`, `ownerQuestions`, `pushesOf`, `REQUESTS` and `reminder`. Their tests are in the gate set.
- data: `snoozes/*.json` on `braid-requests`, events only added. No existing file changes.
- upgrade:
  - An older braid keeps `snoozes/` when it writes (tested). It doesn't read the folder, so its board shows snoozed questions as open.
  - An older page reads questions without `snoozed` as not snoozed (`isSnoozed` checks for a missing field).
- docs: as listed above.
- client communication: the braid-pm paragraph reaches running PMs after the user merges it into `main`. The README describes snooze.

## Verified

- The gate passes on the set above: 582 tests, 0 failed, 7 min 54 s (`npm run verify -- -Tests …`, output in the worker's artifacts folder).
- The guard tests and `snooze` pass after the fix: 51 tests, 0 failed, 3 min 19 s (same command).
- Each reader's check is pinned: removing it from `dist/` fails its test (log, `Found:` entry of 2026-12-22).
- The two boards agree on a snooze and a lift: `run/two-boards.out`, and the log's `Measured:` entry of 2026-12-22.
- Times over a weekend and a clock change: `test/snooze.test.ts` with `TZ=Europe/Berlin`.
- Desktop and phone screens of the demo board: `docs/design/board-screenshots/180-184`.

## Assumed or not checked

- inferred: a snoozed T3 approval keeps its thread's long-turn mark off, because the thread has a pending approval (`turn.pending > 0` in `src/board/long.ts`). That holds snoozed or not; there is no snooze-specific test.
- assumed: two boards refreshing within the same seconds can send the message twice (Open, above). Not measured.
- not checked: the snooze action on the Tailscale listener. It is guarded like every action, and no snooze-specific test covers it.
