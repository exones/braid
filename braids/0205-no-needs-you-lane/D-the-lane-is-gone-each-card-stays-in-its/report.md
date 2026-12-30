# 0205/D The lane is gone: each card stays in its real lane, with a mark

## What changed and why

The board has no Needs You lane. A card is in the lane that says how far its work is, and what it needs stands beside that: a mark "Waits for you" that opens the question or row in the panel, and a mark "Something broke" that says what, since when and who was told.

- **Lane.** `laneOfWork` (`src/board/model.ts`): Done, else Held, else Queued in the line, else Working when started or an agent runs, else Not started. A brief that can't be read keeps the lane of its last status on the record.
- **Need.** Kept on the card (`need`, `ownNeed`), with the alarm in parts (`need.alarm`: title, line, left, user, merge). Readers that asked for the lane `Waiting` ask for the need.
- **Marks.** `src/board/signs.ts` (pure) and `web/src/Signs.tsx`. They stand beside 0204's line about a click.
- **Counts.** The header chip "N for you", the phone's Requests tab and the programmes read one function with no filter (`shownCount`); only the panel's own heading follows its filters. A row link drops each filter and search that would hide its row.
- **Phone.** No Needs You tab; the first visit still opens Requests when something waits.
- **`braid status`** prints the lane, then `waits for you: <kind>` or `broke: <kind>`.
- **Old state.** The browser's `Waiting` key is ignored. `.braid/notified.json` keys are unchanged. The PM's nudge state has a version, so the update sends no nudge again.

## Pictures

From `braid board --demo` in a scratch home, beside `../A-mockups-the-board-without-needs-you-on-a/mockups/`.

| Built (`screens/`) | Mockup |
| --- | --- |
| `desktop-board.png`, `desktop-opened.png` (after a click on a "Waits for you") | `1-board-desktop.png`, `3-panel.png` |
| `desktop-told.png`, `phone-told.png` (0205/B's line: who was told, and when) | `2-cards.png` |
| `desktop-empty.png`, `phone-empty.png` (the demo's rows and questions taken out in the browser) | `4-panel-empty.png` |
| `phone-first.png`, `phone-board.png`, `phone-broke.png` | `6-phone.png` |

Differences from the mockups:

- In a narrow lane the "Waits for you" mark shows `›`; `Open ›` where there is room. Its words wrap to two lines there.
- A mixed set reads "Waits for you: 1 question, 1 merge" (the mockups draw no mixed case).
- A broke mark of a strand names it (`· 0002/B`).
- The line under a broke mark is mockup 2's long form, not mockup 1's short one.
- A merge the PM still has shows a grey mark until it is yours (not drawn).
- A programme's chip reads "9 for you · 6 decide · 1 merge · 2 FYI": its parts are the chip's kinds, FYIs included as the panel counts them.
- On the phone an alarm's link says "it's in your Requests", the tab's name.
- The empty panel keeps the demo's "came back" and "already answered" cards above "Nothing waits for you": they are the demo's outgoing clicks.

The demo's numbers, names and programmes are its own sample data, not the mockups'.

## Readers of more than the headline need

A card shows one need; a second one stands under it, on the braid or on a strand, and an overdue resume may show in none. Whether a pause needs you is therefore told from the pause, not from the needs shown: `pauseBroken` on the card (`src/board/model.ts`), set where the card shows a need and there is a limit alarm, an overdue resume, or a stall as the headline, which is when `main` kept a paused card out of Held; a card that shows nothing, such as a goal in wrap-up while something runs, has no flag. Its readers go through `heldAndAsking` (`src/board/question-list.ts`) or read it directly.

A table in `held-lane` covers each pause state (ordinary, weekly, failed, partial, resume overdue) x what stands on top (nothing, a question, a handover, failed checks) x a story, a goal's own number and a goal's strand, each with an idle and a working coordinator, for the slot (`runs`), `tidyState`, `takenIn` and `betweenStrands`. A second table covers a goal in wrap-up (every strand Done, the final PR open) under each pause state, with the coordinator or a reviewer running or idle, nothing asked or a request with the PM. The expected cells of both were produced by a build of `main` (2057d99d) running the same code; both builds ran both tables: **none of the 180 and the 40 cells differs**.

Differences from `main` on purpose lie outside the tables:

- A strand with an unreadable brief under a pause (`tidyState`, `betweenStrands`): `main` put the braid in Needs You whatever the pause, so `tidyState` was null and `betweenStrands` could name that strand; now the braid is in Held, `tidyState` answers Held and nothing is between. An unreadable brief moves no lane.
- A Not active question gets no mark, and a braid of the line that waits for you isn't counted as waiting for the PM.

| Reader | What it does now | Test |
| --- | --- | --- |
| `runs` (`src/board/programme.ts`) | a failed or partial pause keeps its slot under a question or failed checks; a braid of the line that waits for you keeps it under a weekly limit, which shows it in Held | `held-lane` |
| `tidyState` (`src/board/tidy.ts`) | a Held braid whose pause needs you (`pauseBroken`) keeps its threads, also when its alarm stands under a question or is not shown at all | `board-tidy`, `held-lane` |
| `takenIn` (`src/pace/taken.ts`) | the same two cards keep their places; a PR that waits only for you gives its place back there too | `pace`, `held-lane` |
| `betweenStrands` (`src/pace/taken.ts`) | a Held braid with a broken pause is between two strands as when it was in Needs You; one in the line was left out before and still is | `pace` |
| programme's `queued` | a braid of the line that waits for you isn't "waiting for the PM" | `held-lane` |
| `brokeOf` (`src/board/signs.ts`) | a merge row hides only its own item's merge alarm, not another strand's grey mark | `signs` |
| `waitsOf` (`src/board/signs.ts`) | a Not active question gets no "Waits for you": the card keeps its "not active" chip | `signs` |

Headline only, and unchanged because `main` read the headline there too: `onlyTheUser`'s `verb` (`taken.ts`), `rank.ts` ("waits for you" in Working's counts), `needsSomeone`, `braid status`'s "waits for you / broke" words, `marks.ts`' icons, `Hold.tsx`'s words. The notifier builds its pushes from requests and alarms, not from the headline; the nudge reads lanes and requests. Left as it is: an FYI beside a question shows no chip on the card (the panel shows and counts it), and a broken pause's braid with a wait counts as held, not waiting, in its programme's status line.

## Readers of a card's lane

For a card that was in Needs You: it now has the lane of its work and a `need`.

| File | What changes, or why nothing | Test |
| --- | --- | --- |
| `src/board/model.ts` | derives the lane from work alone; Start is off while a need other than an FYI is open ("it waits for your answer", "something of it broke"), as it was in Needs You | `lane-table`, `lanes`, `states` |
| `src/board/programme.ts` | `runs`: a Held card with a limit need and a Queued card that needs someone are judged as Needs You cards were; nudge state versioned | `held-lane`, `programmes`, `board-nudge` |
| `src/pace/taken.ts` | a PR that waits only for the user gives its place back by the need; a queued card that needs someone is not left out | `pace` |
| `src/board/rank.ts` | a card with a question to the user counts as waiting, not at work | `board-working` |
| `src/board/pause.ts` | Hold and Resume show by Working, Held and the pause | `board-hold-go`, `board-steer` |
| `src/board/tidy.ts` | a card that needs someone is not tidied, by the need | `board-tidy` |
| `src/board/marks.ts` | labels; icons of a needing card | `marks`, `pauses` |
| `src/commands/coordinate.ts` | `braid status` and `braid next` words | `coordinate` |
| `src/braids/plan.ts` | no `Waiting` case for a plan row | `programme-close` |
| `src/board/question-list.ts` | `needsYouCount` gone; `needsSomeone` | `board-t3-requests`, `board-several-requests` |
| `web/src/App.tsx` | lanes, marks, header chip, phone tabs, Merge button when not Done, strip colours | `board-switch-ui`, `board-card-chip` |
| `web/src/Hold.tsx` | the hold's words read "asked" from the need | `board-switch-ui` |
| `combined.ts` | counts per lane: one lane fewer, no code change | `board-projects` |
| `holdall.ts`, `holding.ts`, `launch-clicks.ts`, `move-clicks.ts`, `valve.ts`, `questions.ts`, `t3-requests.ts`, `message.ts`, `commands/launch.ts`, `commands/start.ts` | ask only for Done, To Do, Queued or Held, or whether it is Working: a former Needs You card answers by its real lane, which is what each asks | existing |
| `commands/board.ts` | the "held; Go releases it" refusal asks for To Do or Queued, now true of such a card too | existing |
| `commands/clean.ts` | prints the lane in a reason a checkout stays | existing |
| `web/src/Lanes.tsx` | buttons by Held, Done, To Do, Queued, Working: the card now gets its lane's buttons | existing |
| `sweep-queue.ts`, `userfirst.ts`, `worklist.ts`, `notices.ts` | their `.lane` is a T3 message's lane, not a card's | none |

## The search for the old words

`grep -rnE "Needs You|Waiting|needsYou|needs you" src web/src`; what is left, and why:

- `rows.ts`, `message.ts`: `|Waiting|` in push keys and `PushLane`: stored in `.braid/notified.json`; a change would push again.
- `App.tsx`: "Waiting on braid …", "Waiting until …", "Waiting · N" (wait records), a comment on the old browser key; "needs you" for the programmes' section and the phone's strip, as mockups 5 and 6 draw them.
- `programme.ts`, `demo.ts`, `marks.ts`, `pm.ts`: "The PM needs you", "Waiting on the user, through the PM": words about the user, not the lane; two comments mean the programmes' section.
- `t3.ts`, `t3-requests.ts`: the type `T3Waiting`. `t3queue.ts`, `userfirst.ts`, `worklist.ts`, `sweep-queue.ts`: `WaitingMessage`. `gitio.ts`, `handoffs.ts`, `state.ts`, `commands/t3.ts`, `resume.ts`, `cli.ts`: unrelated waiting.
- `palette.ts`, `model.ts`: comments on the programmes' amber and the waits badge.

## Tests

- Added: `test/lane-table.test.ts` (each stored status × in the line × held × kind of need), `test/signs.test.ts`; in `board-rows` each case now also checks its mark and that an agent had it first; in `board-nudge` an old `broke.json`; in `board-working` the count.
- Deleted: `board-switch-ui`, "no filter: Needs You stays mixed across projects, most urgent first": the list and its order (`needsYouOrder`) are gone.
- The rest got the new lanes as expectations. In `board-hold-go` the rows for a card in Needs You went with the lane.

## Docs

This PR keeps the docs it makes untrue (`docs.update: both`); 0205/E checks them as a whole.

| Doc | Now |
| --- | --- |
| `docs/board.md` | updated: the lane rules, what a card needs, the two marks, the count chip, and the lines that named the lane |
| `README.md` | updated: five lanes and the marks; `docs/images/board.png` and `board-phone.png` are new from the demo, with new alt texts |
| `docs/cli.md`, `docs/braids-format.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/roadmap.md` | updated where they named the lane |
| `docs/decisions.md` | updated: the 0205 section, and notes on D32, D46, D88, D124, D0149.1, D0150.1, D0180.8, D0183.9 |
| `braid --help` (`src/cli.ts`) | updated |
| `docs/development.md`, `docs/npm-distribution.md` | unchanged: nothing there names the lane |
| The skills | unchanged: 0205/E's |

- Past decisions keep their words.
- The pictures under `docs/design/board-screenshots/` that `docs/board.md` shows are records of earlier items and still show the old lanes; not retaken here.
- In the two README pictures the demo's "Outgoing: 8, 5 failing" button is hidden in the browser, and the desktop one has the programmes panel collapsed, as the old picture had.

## Open

- CI on the final head.
- The PM's live check after the install.

For later items: none

Needs the user: none

## Impact

- components: the board (lanes, marks, counts, phone tabs), `braid status`, `braid next`.
- data: `/api/board` and `/api/all` lose the lane `Waiting` and gain `need.alarm`, `ownNeed`, `pauseBroken`; the PM nudge's stored state in `.braid/broke.json` has a version prefix.
- upgrade: `notified.json` and `broke.json` written by `main` load; no push and no nudge repeats. An open board page shows the new lanes after a reload.
- docs: the lane rules and marks in `docs/board.md`, and the other docs listed above.
- client communication: the lane is gone for the user; the README says so.

## Verified

- Docs: `braid check` and `scripts/Test-DocsGate.ps1` (links and anchors, line endings) pass.
- Type check: `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0.
- The lane table fails on the old code (15 of 15) and passes now.
- The fix round's new assertions fail without its source changes and pass with them (`signs`, `board-filter`, `board-tidy`, `pace`, `held-lane`, `signs-page`, `board-t3-requests`).
- The table in `held-lane` differed from `main` in 11 of its cells on bd1627d9, all with an overdue resume under a question; it differs in none now.
- `board-click-shows` failed on 9ba3ef3a and 884e325a (CI and here): with one lane fewer both side panels fit at 1600 px, and a programme the panel counts something for stands under Needs you. The test now opens no panel and expects one held programme.
- Test files run one at a time and passing: every file this branch changes, and `board-climb`, `board-working`, `board-rows`, `board-question-first`, `board-moves-pairs`, `board-tap`, among others.
- The page shows no script error on desktop and phone: headless Chrome over `braid board --demo`, `screens/`.
- One count: `board-t3-requests`, "one count: …".

## Assumed or not checked

- assumed: the files not run here pass; CI runs the suites.
- not checked: a real phone; the pictures are headless Chrome at 360 wide.
- not checked: the board on real data.
