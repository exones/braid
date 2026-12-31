The docs and the skills describe the board without the Needs You lane, and a coordinator and a PM know what to do with an alarm's message.

- **`docs/board.md`:** the places that still spoke of the lane, or of what the page no longer shows, now follow the code (broken waits, requests, the cleanup request, holds, long turns and their age, which rows a held or queued braid still shows, tidy, pushes, the details boxes, the phone). The part on `.braid/broke.json` names `<key> left` and `<thread> waits` beside who was told.
- **Pictures:** 17 are new from `braid board --demo` (the board, expanded, Details off, the Held lane, a held programme, the Questions panel six times, the programme chip twice, a braid with no request, the headings, the projects twice). 43 whose subject is something else keep the old picture and say "*Older lanes.*" beside it; the page's top says what that means.
- **Skills:** the lanes' table loses its row, and `braid` and `braid-pm` say what to do with an alarm. They name no times; those stand in `docs/board.md`.
- No product code changed. The docs show no fault in the code.

## The skills beside the messages

`src/board/nudge.ts` (`tellMessage`) builds each message, with the words of `src/board/model.ts` and the last sentence from `src/board/climb.ts` (`nextWords`):

| To | The message |
| --- | --- |
| coordinator, an alarm | `From the board: 0123/A checks failed on its PR (verify) and nobody works on them, since 14:00. Fix the PR or re-run the check. Next: the PM hears it at 14:20.` |
| PM, the same alarm | `From the board: 0123/A checks failed on its PR (verify) and nobody works on them, since 14:00. The coordinator was told at 14:10. Fix the PR or re-run the check. Next: the user hears it at 14:40.` |
| PM, a long turn of the coordinator | `From the board: 0123 has a long turn: …, since 14:00. If it is long on purpose, say so: braid long 0123 <duration> "<what>" --thread <id>. Next: the user hears it at …` |
| PM, an accepted PR | `From the board: 0123 has PR #45 accepted and no request for its merge open, since 14:00. Merge it, or ask for the merge. Next: the user hears it at 15:00.` |
| coordinator, idle | `Nudge from the board: 0123 looks idle: no running agent, no open request or wait, no hold, since 14:00. Go on with the next step, or open a request or wait and end your turn. Next: the PM hears it at 14:20.` |

The changed passages:

- `braid/SKILL.md`, "The board's messages": "`From the board: <id> <what is wrong>, since …`: an alarm; do what it says, or say in your turn's last message why it is fine; no reply to the board." (`Nudge from the board` stays as it was.)
- `braid-pm/SKILL.md`, "The board's messages": "`From the board`: a braid missed its estimate, or an alarm (what is wrong, since when) its coordinator didn't end or can't; steer the coordinator or do what it says (a merge only as your merge rules allow), or say in your turn's last message why it is fine; no reply to the board."
- `braid-pm/SKILL.md`, "Pass": "so it waits in the user's Questions panel". "Weekly windows": "the user sees it in the Questions panel."
- `braid-pm/references/plan-format.md`: "Working: `running`" (was "Working and Needs You").
- `braid/references/workflow.md`: "Queued and Held are lanes, not stored statuses." and "Its five lanes say how far the work is. What waits for the user (a question, a PR to merge, an alarm no agent acted on) is in its Questions panel and a mark on the card; it moves no card:"; the table's Needs You row is gone.
- `braid/references/limits.md`: "**A weekly window** pauses the same way, and the user sees it in the Questions panel until the reset."

The alarm of an accepted PR goes to the PM only (`src/board/model.ts`), so only the PM's line speaks of merging.

Read as each role: a coordinator and a PM act on the message or say why not, and neither answers the board. A worker gets no alarm, and its skill never named the lane.

## News for running coordinators and PMs

For the PM to send after the merge and the install:

> The board has no Needs You lane any more. Cards stay in the lane of their work; what waits for the user is in the Questions panel and a mark on the card. When something breaks (failed checks, a stall, a long turn, a broken wait, an unreadable brief, an accepted PR with no request), the board tells the coordinator first, then the PM, then the user. A message `From the board: <id> <what is wrong>, since …` is such an alarm: do what it says (a PM merges only as its merge rules allow), or say in your turn's last message why it is fine. Don't reply to the board. Reread "The board's messages" in your skill.

## The search for "Needs You"

Over README.md, `docs`, `src`, `web/src` and `.agents/skills`, without regard to case. The skills have none left. What stays:

| Where | Why |
| --- | --- |
| `docs/board.md` 7, 23 | say that the lane is gone |
| `docs/board.md` 250, 253, 255, 475 to 497, 659; `docs/cli.md` 72; `docs/braids-format.md` 467; `docs/getting-started.md` 10; `src/cli.ts` 109; `src/commands/requests.ts` 654; `src/board/programme.ts` 153, 368 | the group "Needs you" of the programmes panel, which exists |
| `docs/roadmap.md` 12 | the lanes over time, with its end in 0205 |
| `docs/decisions.md`, `docs/decisions-history.md`, `docs/design/board-mockups/` | past records; 0205/D noted the change on the decisions it touches |
| "needs you" as plain words (README.md 64; `docs/board.md` 3, 46, 49, 57, 210, 247, 290, 523, 571, 669, 760, 1232, 1258; `docs/autonomy.md` 149; `src/board/marks.ts`, `model.ts`, `demo.ts`) | no lane is meant |

## Docs checked

| Doc | |
| --- | --- |
| `docs/board.md` | updated |
| `docs/cli.md`, `docs/getting-started.md` | updated: the cleanup request is in the Questions panel |
| `README.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/decisions.md`, the help text | unchanged: 0205/B, C and D made them true. `docs/braids-format.md` doesn't describe `.braid/broke.json` |
| `docs/development.md`, `docs/npm-distribution.md` | unchanged: nothing names the lane or the alarms |

Decisions: the user decided the skill change with the plan. Mine: pictures about something else than the lanes are marked, not taken again, because several show data the demo doesn't have.
For later items: none
Needs the user: none

## Impact

- components: the skills `braid` and `braid-pm`.
- docs: `docs/board.md` and its pictures, `docs/cli.md`, `docs/getting-started.md`.
- client communication: the news text above, for running coordinators and PMs.

## Verified

- Type check: `braid gate` (`npm run typecheck`), exit 0, no output from either `tsc`.
- Links, anchors and line endings: `scripts/Test-DocsGate.ps1`: `docs-gate: passed suppressed=0 exclusions=0`.
- The pictures: headless Chrome over `board --demo` with a home of its own, no script errors; demo data only. The script stops the board and the browser it started.
- No use of the lane is left in the skills: the search above.

## Assumed or not checked

- assumed: the skill tests pass; CI proves them on the PR's head.
- not checked: the docs were compared with the code where they name the lane, the marks, the alarms, the rows and the pushes, not line by line in parts this braid doesn't touch.
