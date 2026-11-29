What changed: the lanes now say what works. The board has a sixth lane, Held (right of Working), every lane collapses and opens from its header, and a request the PM forwarded on a held or paused braid reaches the user at once, marked, without a push.

- **Held lane.** A braid under a hold or a limit pause, and its strands not Done, read Held. The counts (project rows, phone tabs, the programme card's "running") leave them out of Working. Holds are listed under "On hold", limit pauses under "Paused for a limit". A Held card says who holds it, since when, the words, what it waits for and how many threads answered Held; a limit card says the window and the resume time. A held braid with a PR to merge or a question keeps it, marked "held".
- **Alarms stay in Needs You.** A pause whose resume is 25 min overdue, and a weekly or failed limit pause, are still Needs You: the pause itself is broken.
- **Collapsing.** Only Needs You and To Review start open; the choice is kept per lane (local storage `braid-lanes`). The phone shows one lane per tab, as before.
- **Forwarded requests.** `routeOf` gives a forward to the user also during a hold or pause. The card and the Questions panel mark it, `pushesOf` sends nothing for it (the merges group too), and the push goes out at the resume. A request still with the PM stays with the PM.
- **To Review** (the user's correction to the mockups): a PR the PM is still checking, and an accepted PR that merges into a `braid/` branch, read Working.
- **Demo.** `braid board --demo` shows 0001 held by the user (with a PR to merge and a forwarded question), 0005 held by a PM, 0025 and 0026 paused.

Why: the Working count included braids that did nothing, and forwarded requests on held braids were never seen.

Validation:
- New `test/held-lane.test.ts` (lanes, counts, a PR and a question in Held, a forwarded request marked held with no push until the resume, the programme forwards, To Review, the demo). Older expectations updated where a paused braid now reads Held, a forward during a hold now reaches the user, and a PR the PM checks left To Review.
- Gate (`npm run verify`): passed, 1030 tests, 1029 pass, 1 skipped, 0 failed, about 26 minutes. An earlier run on the same code had one failure, the lock timing test "the board's asynchronous wait outlasts a moving lock queue too" (`test/requests.test.ts`), which passes alone.
- During the work the C: drive ran out of space for a few minutes; I waited, deleted nothing, and checked the edited files were intact.
- F: drive: nothing was run against it after the user's rule. Before the rule arrived, one drive listing (`Get-PSDrive`) showed its free space; nothing on it was read, listed or written.
- Screens, from the demo board:

![First open: only Needs You and To Review](C:/Users/exon/.braid/artifacts/braid/0086/D/1-lanes-first-open.png)
![Lanes opened, Held with its two parts](C:/Users/exon/.braid/artifacts/braid/0086/D/2-lanes-all-open.png)
![The Questions panel with held requests](C:/Users/exon/.braid/artifacts/braid/0086/D/3-questions-held.png)
![Phone, the Held tab](C:/Users/exon/.braid/artifacts/braid/0086/D/4-phone-held.png)

Differences from the mockups: Go, Hold and Hold all are 0086/E and F. A held braid that a programme runs shows a forwarded question as the card's quiet PM line (when nothing else asks), as forwards under a programme did before; in the demo the card shows its PR to merge and the question is in the Questions panel.

Docs updated: `docs/board.md` (Lanes, how a lane is chosen, requests, Paused, programmes, phone tabs), `docs/cli.md` (`braid forward`), `docs/decisions.md` (D0086.2).

Decisions:
- Pause alarms stay in Needs You, because only the user can act on a broken pause.
- "Never reaches the user" is read from the PR's base: an accepted PR into a `braid/` branch is the coordinator's merge. A handover to the user is a request and still shows in To Review.
- The no-push line reads "no push while held": a forward pushed before the hold had its push cleared, as before this change.

Open: nothing.

For later items:
- 0086/I: `docs/images/board.png`, `board-phone.png` and their alt text in the README still show five lanes; `docs/design/board-screenshots/91-paused-board.png` shows paused braids in Working.
- 0086/G: the programme card's status words still come from the plan.
- Leftover: `test/requests.test.ts` "the board's asynchronous wait outlasts a moving lock queue too" can fail on a loaded machine.

Needs the user: none
