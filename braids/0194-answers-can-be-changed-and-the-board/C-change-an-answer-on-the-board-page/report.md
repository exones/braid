# 0194/C: Change an answer on the board page

## What changed

- **Change an answer on the page.** ✎ Change is on a "sent" line, on the line at the bottom of the window and on each Decided row. The card (`web/src/Change.tsx`) reads the facts when it opens; the options can't be pressed until they are there; one tap on an option, or Send on typed text, records the change. A newer answer refuses it and is shown. ▴ closes the card and leaves typed or refused text as it is. The card that changes a programme's "Close" says that "Not yet" reopens the programme.
- **Unsent text is kept.** Typed text and a pressed option stay in the browser (`braid-unsent`) until that very text is recorded or discarded: two tabs keep each other's, what is typed during a send stays, and Acknowledge and Dismiss delete none. A change recorded though its reply was lost isn't called refused. A draft of a change card stays in that card and is no "closed" card. A question that closes first keeps a red card with why, the text, **Send it anyway** and **Discard**, also after a reload. A changed or late answer the board refuses keeps its text the same way and says why (the coordinator's addition, for 0093/B's refusals).
- **Decided** shows "changed by you", the answer before, whether the agent has the new one and, for a braid, that braid won't merge it until then.
- **Wakes** carry an answer and its reason as written, on one line, and go to T3 on standard input (`src/board/wake.ts`). `safeText` and the other notices are unchanged.
- **Facts** (`src/board/answerfacts.ts`): an earlier delivered answer counts as something the agent had; a full PR list without the item's PR reads as `unknown`.
- **Demo:** a changed answer not yet told, a late one, one whose PR merged, one withdrawn under a typing page; the demo's `answer` action returns facts.

Why: the user corrects an answer in two taps, seeing first what was already done with it, and loses no typed text.

Where each open choice is made (parent decision 18):

| Choice | Where |
| --- | --- |
| The 2 minutes | `KEPT_MS`, `src/board/sends.ts` |
| The text field on every change card | `web/src/Change.tsx` |
| Where unsent text shows | `withLate`, `src/board/sends.ts` |
| What Decided lists | `decidedOf`, `src/board/questions.ts` |

## The page against the approved frames

Screenshots: `run/*-desktop.png` (1400×900) and `run/*-phone.png` (390×844), from the demo board on CI's Ubuntu runner.

| Frame | Screenshot | Differences |
| --- | --- | --- |
| 1a the "sent" line | `f1-sent-card` | none seen |
| 1b the bottom line | `f1-changed-line` (after a change) | says "changed by you"; the phone's hide button stays today's ×, not "✕ Hide" |
| 2a not told yet | none | not on screen in the demo run; the words come from 0194/B's facts |
| 2b–2d the change card | `f2-change` (the merged case, 2c) | the Agent line is 0194/B's wording ("its thread changed in T3 since", as T3 can't tell work from a rename); no time on the PR or in the header; options read "A. …", not "A · …" |
| 3 a programme's Close | `f3-close-change` | the line is there; the demo's record has no delivery marks, so the Agent row says "unknown whether it was told" |
| 3a Decided | `f3-decided` | a dismissed row is tagged "dismissed by you" and quotes today's text |
| 3b dismissed | none | a dismissal the agent was told of shows the undo sentence, not "It gets this as a normal answer": 0194/B's wake says the answer changed (log, `Decided:`) |
| 3c acknowledged | none | compared with the code: tag, Closed and Agent rows match, and no "It gets this as a normal answer". The frame's "Item 0001 is in progress" is missing, and an item without a PR gets a "PR none yet" row the frame lacks: 0194/B's facts hold only the PR and whether the item is Done |
| 3d no options | none | compared with the code: the field reads "The new answer, in one line"; the rows are those of 2b–2d |
| 4a, 4b told, not told | `f4-changed-row` (both, with the merge line) | the tags are coloured text, not pills |
| 4c not delivered | `f3-decided` (today's line with Retry) | today's wording |
| 5 answered meanwhile | none | the demo's action accepts any change, so the refusal can't be shown there; `test/board-change-page.test.ts` covers the refusal and the newer answer read back |
| 6a withdrawn while typing | `f6-late` ("Your text, not sent:") | the header shows no age and, as the script seeds only the text and not the question, no asker line |
| 6b–6d met, an option, the PM first | none | the same card with other rows |
| 7 the fresh session | none | 0194/D |

## What the page shows, state by state

Walked through on paper and read against the code (`noticesOf`, `lateOnes` in `src/board/sends.ts`; the cards in `web/src/`). "Line": the bottom of the window. "Late card": the red "closed" card.

| Send of this request | Request open | Closed, text kept | Closed, no text kept |
| --- | --- | --- | --- |
| none | the card's field holds the text | late card | nothing (Decided) |
| under way | the card says Sending | late card, saying Sending; no line | line, once the read drops it |
| recorded | the card says "sent" until the next read | line for 2 minutes or until ✕, then the late card | line, then nothing |
| refused or failed | the card says why; the field holds the text | late card, with why the request closed; no line | line saying it |

- **Change card's draft** (typed over a closed request): never a late card and never hides a line. It stays in that card's field, also after ▴ and a reload. While its send is under way there is no line; a failure is said in the open card, or in the line when the card was closed. A refusal marks the draft only if it is still the text sent.
- **Recorded as the record shows it** (a lost reply, a reload mid-send): the kept text goes; the line says "answered by you".
- **Two tabs:** kept texts are shared, sends are each tab's own. So the other tab shows the late card while the sending tab shows the line.
- **Reload:** sends and kept texts are read back. A send left mid-way reads "not confirmed" after 90 seconds on an open card.

Where neither shows, by design or unchanged:

- The late card's project isn't selected: the line shows; after it goes, the card waits for the project to be shown. A panel filter can hide a late card as it hides any card.
- The request left the list but isn't closed (it went to the PM, or its project's read failed): no late card, the text stays kept and the card returns with the request. A failed send's line is hidden too meanwhile.

## Merge with the braid branch (0093)

`origin/braid/0194-answers-can-be-changed-and-the-board` at `02f17c9d9`, merged as `6ed9ab758`.

| Conflict | Resolved as |
| --- | --- |
| `src/board/wake.ts` | standard input (this item) with main's notice check object `{ sent, check }` |
| `src/commands/board.ts` | the demo's facts action (this item) and `demoSources`' `paceMode` (main) |
| `web/src/Questions.tsx` | one box rule, `boxText`: typed here since the card opened, else the kept text, else a refused send's text; main's `draft` and `pressed`, plus keeping what is typed |
| `docs/board.md` | this item's "While it sends" and "Changing an answer", with main's sentences on a refused typed answer |

Merged by themselves and read: `src/board/sends.ts`, `src/board/demo.ts`, `web/src/App.tsx`, `web/src/sends.ts` and the tests. `web/src/sends.ts` got server snapshots for the kept texts and the open change card, as main added for sends.

What 0093 means here:

- The board's `answer` action checks a changed and a late answer as a first one, before anything is written, so the change card and "Send it anyway" keep the text and show the refusal's words. The test uses the real refusal now. The page sends no reason; `--reason` is the command line's, which 0093 checks itself.
- One test of main, `test/board-answer-refused.test.ts`, got the same change to its fake T3 as the other fakes: it reads the wake from standard input. Its assertions are unchanged.
- A late card stays while its field is retyped, emptied or passing through the recorded answer (the review's second suggestion): only Discard or a recorded send removes it.

## Validation

- CI runs the tests; nothing was run on the worker's PC but `npm run typecheck` and `node --check` (the PM's temporary rules).
- Screenshots and tap count: a temporary CI step ran `run/shots.mjs` (no dependency, the runner's Chrome) and uploaded the images. The step is removed again, so the PR changes no workflow. It ran once more after the review, for the programme card and the late card's new label.
- The red run, asked for by the coordinator: draft PR #744, a throwaway branch with only the two behaviours switched off, closed and deleted after.
- Re-check of `402edf0a`: the blocking finding and the three suggestions are fixed, each with a test. The tests were pushed alone first (`f70e6e1`, CI run 51462851501): 4 of 2114 fail. The line-or-card test and the failed-write test fail on their assertions; the other two because `markRefused` and `arrivedTexts` didn't exist, which shows less.
- Review of `a01b0173`: all four blocking findings and every suggestion are fixed. The keeping, dropping and matching rules are in `src/board/sends.ts` and `src/board/change.ts`, with tests.

## Docs

- Updated: `docs/board.md` (wakes, answering, Decided, new "Changing an answer"), `docs/decisions.md` (D0194.2).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, the CLI help (no command or usage line changed).

## Open

- ▴ and the storage event are in the page's components, which no test renders; their rules are tested, the wiring is not.
- Size: well over the brief's about 400 lines in 10 files. Most of the rest is tests, the change card and existing fakes that now read standard input; nothing outside the brief's scope but the refusal addition.

For later items: the demo's `answer` action could refuse a stale change, so frame 5 can be seen there; `run/shots.mjs` could become a kept CI artifact for `ui` items.

Needs the user: none

## Impact

- components: the board page and its server (the change and late cards, Decided, the demo's `answer` action) and the wake's transport to T3 (standard input). `safeText`'s other users (`src/board/remind.ts`, `src/board/t3-requests.ts`, `src/board/queuewake.ts`) are unchanged.
- data: a new browser store, `braid-unsent`; an old `braid-sends` entry still loads (the new `change` field is optional). No record or file format changes.
- upgrade: no written data changes.
- docs: `docs/board.md`, `docs/decisions.md`.
- client communication: README unchanged; no skill change.

## Verified

- Gate (`npm run typecheck`, `BRAID.md` as merged from `main`): exit 0 on the worker's PC at the merge.
- The merged head `6ed9ab758`: CI run 51474258992, not finished when this was written; the report's own commit changes only `braids/`.
- Before the merge, at `5a4c572`: 2114 tests, 2110 pass, 0 fail on Ubuntu, Windows passed (CI run 51469690387).
- The kept-text and shell-character tests fail when their behaviour is switched off (CI run 51452846279, PR #744 at `e1c3c05`, Ubuntu: 2105 tests, 2093 pass, 8 fail):
  - "text typed into a question that closes stays, before and during the send, also after a reload": the list of late cards is `[]`, not the kept text.
  - "a refused changed or late answer stays in its box with the refusal, also after a reload": the box holds `''`, not the typed text.
  - "an answer with quotes and shell characters reaches the thread unchanged, alone and combined, and once": the message reads `answered by the user: keep 5 a b 100 sure`. It stops at the first, single message; the combined one isn't reached.
  - Five more fail for the same wake change: two in `test/board-wake-changed.test.ts` (the answer "as written", the percentages), one in `test/board-wake-delivery.test.ts` and two in `test/board-wake.test.ts` (quotes and full stops dropped).
  - "the card of unsent text stays where its question was" stays green: it pins only where a late card stands, which wasn't switched off.
- Two taps at 1400 px and 390 px: CI runs 51444662826 and 51453784651 print `desktop: changed in 2 taps` and `phone: changed in 2 taps`; the script's second tap waits for the facts, and the card's options are off until they are read.
- The pictures in `run/` come from those runs (`f3-close-change` and `f6-late` from the second) and were compared with the frames above.
- A change based on an older answer is refused: `test/board-change-page.test.ts`, in the run at `5a4c572`.

## Assumed or not checked

- The tests of the review's fixes (two tabs, a lost reply, a closed card, the programme line) were not shown failing without their fix.
- No test was run on the worker's PC; the merged tree's tests are CI's to judge.
- The late card's retyping and the one box rule in the opened card were tested as rules; the new tests weren't shown failing first.
- The red run shows the tests fail with the behaviour switched off in this branch, not on `main` itself, where the new functions don't exist. Its Windows job was still running when the PR was closed.
- assumed: a real phone and the live T3 accept what the tests' fake T3 and the headless browser did; neither was tried.
- The late card in `f6-late` was opened from unsent text written into the browser store by the script, not by closing a question under a typing page.
- The inline `Before` and `not told` states of a PM's answer changed by the user were not screenshotted.
