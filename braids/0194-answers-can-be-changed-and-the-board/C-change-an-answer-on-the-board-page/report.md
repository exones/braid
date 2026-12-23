# 0194/C: Change an answer on the board page

## What changed

- **Change an answer on the page.** ✎ Change is on a "sent" line, on the line at the bottom of the window and on each Decided row. The card (`web/src/Change.tsx`) reads the facts when it opens; the options can't be pressed until they are there; one tap on an option, or Send on typed text, records the change. A newer answer refuses it and is shown.
- **Unsent text is kept.** Typed text and a pressed option stay in the browser (`braid-unsent`) until recorded or discarded. A question that closes first keeps a red card with why, the text, **Send it anyway** and **Discard**, also after a reload. A changed or late answer the board refuses keeps its text the same way and says why (the coordinator's addition, for 0093/B's refusals).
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
| 3a Decided | `f3-decided` | a dismissed row is tagged "dismissed by you" and quotes today's text |
| 3b dismissed | none | a dismissal the agent was told of shows the undo sentence, not "It gets this as a normal answer": 0194/B's wake says the answer changed (log, `Decided:`) |
| 3c, 3d acknowledged, no options | none | not on screen in the demo run |
| 4a, 4b told, not told | `f4-changed-row` (both, with the merge line) | the tags are coloured text, not pills |
| 4c not delivered | `f3-decided` (today's line with Retry) | today's wording |
| 5 answered meanwhile | none | the demo's action accepts any change, so the refusal can't be shown there; `test/board-change-page.test.ts` covers the refusal and the newer answer read back |
| 6a withdrawn while typing | `f6-late` | the header shows no age and, as the script seeds only the text and not the question, no asker line |
| 6b–6d met, an option, the PM first | none | the same card with other rows |
| 7 the fresh session | none | 0194/D |

## Validation

- CI runs the tests; nothing was run on the worker's PC but `npm run typecheck` and `node --check` (the PM's temporary rules).
- Screenshots and tap count: a temporary CI step ran `run/shots.mjs` (no dependency, the runner's Chrome) and uploaded the images. The step is removed again, so the PR changes no workflow.

## Docs

- Updated: `docs/board.md` (wakes, answering, Decided, new "Changing an answer"), `docs/decisions.md` (D0194.2).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, the CLI help (no command or usage line changed).

## Open

- When `main` with 0093 is taken in, the change card's refused text and `boxText` should be looked at together.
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

- Tests on Ubuntu at `3b9fa20`, the last head with a code or script change: 2105 tests, 2101 pass, 0 fail (CI run 51444662826, job `verify (ubuntu-latest)`). The head of the PR differs from it only in `braids/` and in the removed CI step.
- Two taps at 1400 px and 390 px: the same job prints `desktop: changed in 2 taps` and `phone: changed in 2 taps`; the script's second tap waits for the facts, and the card's options are off until they are read.
- The 12 screenshots in `run/` come from that run and were compared with the frames above.
- Unsent text stays, also after a reload; a refused change keeps its text; two pages on one record: `test/board-change-page.test.ts`, in that run.
- An answer with `" % ^ & | < > !` reaches the thread unchanged, alone and combined, once: `test/board-wake-changed.test.ts`, "an answer with quotes and shell characters…", in that run.
- `npm run typecheck` exit 0 on the worker's PC.

## Assumed or not checked

- The new tests failing on `main` was not shown: the one draft-PR round (run 51425844068) stopped at the typecheck of a new test line, before any test ran. inferred: they would fail there, as `test/board-change-page.test.ts` uses functions `main` doesn't have, and `main`'s wake drops the characters the new wake test expects.
- The worker gate (`npm run verify`) was not run, by the PM's temporary rules; CI on the PR's head stands in.
- assumed: a real phone and the live T3 accept what the tests' fake T3 and the headless browser did; neither was tried.
- The late card in `f6-late` was opened from unsent text written into the browser store by the script, not by closing a question under a typing page.
- The inline `Before` and `not told` states of a PM's answer changed by the user were not screenshotted.
