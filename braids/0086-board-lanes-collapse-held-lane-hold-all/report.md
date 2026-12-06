# 0086 report: Board lanes collapse, Held lane, Hold all

Programme pm/autonomous-dev-machine, row P5. Thirteen strands (A to M), all merged into the braid branch; every Completion box holds. The final PR's first review found the programmes panel still reading the plan hold directly; 0086/M fixed it.

## What changed

- **Lanes and the Held lane (0086/D).** Every lane collapses and opens like Done, remembered per lane. Held and paused braids sit in a Held lane with the reason, who held them, since when and what they wait for; Working and the project row count only braids that work. A request forwarded to the user on a held or paused braid shows in the Questions panel marked held, with no push until the resume.
- **One hold record (0086/C).** `.braid/pauses.json` is the one place a hold lives (words, who, since, waits for, optional programme); the board's display, limit pause, resume, nudge, reminders, wake and `routeOf` read holds through one function. A hold set only in the plan file now stops a limit pause (leftover yd2t). `braid pause --programme --hold` and `braid resume --programme` hold and go a whole programme.
- **Hold and Go (0086/E).** On a braid's card and a programme card, with a reason; every working thread, its coordinator and the PM get the text by code through one seam.
- **Hold all (0086/F).** From the board and the CLI: a hold per open braid of each chosen project, the text to every working thread and child, a progress view counting the threads' own `Held:` replies, Go all clearing only Hold all's holds. The board never resumes or nudges a held braid; an unreadable `pauses.json` fails closed.
- **Finishing a programme (0086/G).** The user closes a finished programme (`braid programme close`, from its card or by answering); the record says who and when. The programmes panel has Held/Paused and Finished groups, collapsed by default; plan rows take their state from the braid's lane.
- **Limits as what is left (0086/B).** `limits:` in the "left" form (the old form still read, with a note), `braid limits`, chips, meters and the limits panel show what is left; leftovers qap7 and 7ija fixed.
- **Long turns, quieter nudges and pushes (0086/J)**, added during the run: the Long turn mark, no idle nudge while a coordinator waits on a PR it watches, growing gaps between reminders.
- **T3 approvals and questions become requests (0086/K)**, added during the run: a thread waiting in T3 shows as a request (Requests tab, Questions panel, badge, Needs You, the programme card), opens the thread in T3, closes when T3 clears it, pushes once with only a Thread button; braid never approves or answers in T3.
- **Skills (0086/H).** A hold wins over queued or woken work in every braid skill; hold and go are one command each (`braid resume` sends the go texts); the PM asks once to close a finished programme.
- **The programmes panel reads the plan hold through the one function (0086/M)**, the fix for the final PR's blocking finding: after Go, a programme held only by its plan leaves Held/Paused.
- **Mockups (0086/A)** approved by the user before building; **0086/L** merged main into the braid mid-way; **docs (0086/I)** brought up to date as a whole, with new decisions D0086.10 (Held lane) and D0086.11 (limits as the share left).

## Why

The board said braids worked when they were held, a programme hold set in the plan file let a limit pause through, "Hold all" didn't hold every thread, finishing a programme wasn't the user's act, and the limits spoke of what was spent. The user wanted the board to say truthfully what works, what is held and what is left.

## Docs

0086/I checked every doc in BRAID.md `docs`: README.md, docs/board.md, docs/autonomy.md, docs/decisions.md, docs/braids-format.md and docs/roadmap.md updated; docs/getting-started.md, docs/cli.md, docs/development.md, docs/npm-distribution.md and the CLI help unchanged in 0086/I (the strands had updated cli.md and getting-started where they changed behaviour). Screenshots retaken on the demo board.

## Impact

- `.braid/pauses.json` records carry more fields; older readers still read them as holds (0086/C report).
- `limits:` thresholds are read as the share left; the old bare-number form is still read, with a note.
- New commands and options: `braid pause --programme`, `--all`; `braid resume --programme`, `--all`; `braid programme close`.
- The plan file's `hold:` is used only for a programme with no open braid.

## Verified

- Every strand's Completion boxes are ticked on the braid branch and each has a report; each strand's PR passed its independent review and CI (`verify` on ubuntu and windows) before merging: #416, #415, #418, #421, #423, #425, #426, #510, #512, #511, #513, #514, #516.
- Braid box to strand: lanes and Held lane, forwarded request marked held: 0086/D; Hold and Go: 0086/E (record: 0086/C); Hold all: 0086/F; one hold place and yd2t: 0086/C, with the programmes panel through 0086/M; finishing a programme and the panel groups: 0086/G; T3 approvals as requests: 0086/K; limits as what is left, qap7 and 7ija: 0086/B; docs: 0086/I.
- Gate: `gate.braid` is `none`; `braid wait 0086` reported `verify (ubuntu-latest)` and `verify (windows-latest)` green at 2be41b0 on the braid branch (the full suite); the tip after it changes only `braids/`. The final PR's CI runs the full suite again.
- `origin/main` was already merged into the braid branch (`git merge origin/main`: already up to date).

## Assumed or not checked

- not checked: the board live end to end on real data at this tip; that is the PM's live check before the merge into main.
- Open leftover 2026-12-06-drbj: code comments in `src/board/steerer.ts` and `src/braids/pauses.ts` still say an early resume is "under the threshold" (now "above", D0086.11); `src/cli.ts`'s `limits` help says "windows, usage, verdict"; docs/getting-started.md doesn't name the Held lane.

- Open leftover 2026-12-06-uavk: 0086/M's test pins the panel's section, not the card's Go (`Programme.held`) before release.

For later items: leftovers 2026-12-06-drbj and 2026-12-06-uavk.
Needs the user: none
