---
id: '0134'
title: "Sprinters belong to their programme"
status: To Do
labels: ["kind:story", "tier:L", "ui", "ask:process"]
dependencies: []
related: ['0104', '0133', '0139', '0141']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine (row P54). A sprinter (the fast lane from 0104: `braid launch <id> --role sprinter`, a PM's subagent for a small diagnosed fix) belongs to the PM's programme with no manual steps, and the board shows a programme's sprinters in their own collapsed section, apart from its braids.

Today the board ties a braid to its PM only through the plan file's rows, and `braid handover --to pm` / `braid ask --to pm` need the brief's `PM-run (thread <id>)` line. A sprinter item has neither unless the PM adds both by hand. Seen 2026-12-04 (0133: no line, no row until the user asked) and again on 2026-12-06 for 0142, 0143 and 0144, where the PM added a `(sprinter)` plan row and the `PM-run` line by hand each time.

### Working at the end

The PM launches a sprinter for a one-line fix and adds nothing to the plan or the brief. The board's programme panel shows "Sprinters 1" collapsed; opened, it lists the item running, with its title and thread. The sprinter's `braid handover --to pm` reaches the PM; a stall escalates to the PM; a programme hold reaches it. A launch whose story branch is still checked out in another worktree is refused before the worker can fail on it.

Expected size: about 500 to 700 lines (half of it tests) in 15 to 20 files: `src/board/` (one shared helper and its call sites, the programme model), `src/commands/` (launch, requests, clean), `web/src/App.tsx` (the section), the braid-pm skill's "Fast lane", and docs.

## Start here

- `src/braids/reviews.ts`: the launch record (`.braid/reviews.json` of the main checkout). A sprinter's record has `role: "sprinter"` and `pm` (the PM's thread from `--thread`). This is the link.
- `src/commands/launch.ts`: `--role sprinter` (the checks in `fastLaneCheck`, the cap of three per PM) and `--child` (records the child with `pm`).
- `src/board/waits.ts` `pmThreadOf`, `src/board/pm.ts` `runByProgramme`, `src/braids/holds.ts` `openBraids`, `src/board/t3-requests.ts` (`whoLine`, `pmThreadOf`), `src/board/model.ts` (`nudgeOf`, the card's `programme` tag in `toDetail`), `src/board/remind.ts`, `src/board/programme.ts` (`programmeOf`, `programmeOfBraid`), `src/trace/record.ts` `programmeMap`: every place that ties a braid to a programme by `plan.rows`. Search: `rg -n "rows\.(some|find)|pmThreadOf|openBraids|programmeMap" src`.
- `src/commands/requests.ts` `pmOfBraid` / `addressee`: `--to pm` on `braid ask` and `braid handover`.
- `src/commands/clean.ts` `reviewThreads`: a sprinter's record is dropped once its PR merged.
- `src/board/t3.ts` (`fixCoordinators`): the sprinter is its item's coordinator on the board (0104/B, 0143, 0144).
- `web/src/App.tsx`, "Programmes" (around line 2142), and `docs/design/board-mockups/programmes.html`: the panel the section goes into.
- `.agents/skills/braid-pm/SKILL.md`, "Fast lane", and `.agents/skills/braid/references/fast-lane.md`.
- `docs/board.md` ("Programmes", the sprinter paragraph near line 305), `docs/cli.md` (`braid launch`, `braid ask`, `braid handover`, `braid clean`).

## Change

- **One answer to "which programme runs this braid".** A shared helper gives a braid's programme (slug and PM thread): a plan row first, as today; else a sprinter launch record whose `pm` is the `thread` of a plan that is neither done nor stopped. Every place above that reads `plan.rows` for that purpose uses it, so a sprinter item gets everything a plan row gives a braid: stall and reminder escalation to the PM, resume after a limit pause through the PM, forwarded handovers in the programme panel, the programme's hold (board and `braid pause|resume --programme`), the 🧭 tag, `whoLine`, and the trace's programme attribution. The board already reads the records for `fixCoordinators`; the CLI paths read them with `loadReviews`.
  - Shared: `pmThreadOf`, `runByProgramme`, `openBraids`, `programmeMap`, used by the board's stall, reminder, resume, hold and request code, and by `braid pause`/`resume`/`start` and the trace collector.
- **`--to pm` without the brief line.** `braid ask --to pm` and `braid handover --to pm` on a braid with no `PM-run` line take the PM's thread from the braid's sprinter record (the newest, when several). The refusal stays for a braid that has neither, and names both sources.
- **The record lasts as long as the section needs it.** `braid clean` keeps a sprinter's record (it removes no checkout of a sprinter anyway) until the day after its PR merged, so "done today" can show it; the cap of three still counts only items not Done.
- **A Sprinters section in the programme's panel and its details**, collapsed by default, its header `Sprinters <n>`: per sprinter item its id, title, the sprinter thread's link and its state: running, waiting for the user's merge (an open merge handover, forwarded or not), done today. Sprinter items without a plan row take no row in the plan's table; an item that also has a row (the interim rows) shows as a row, not twice. Its open/closed state is remembered per viewer like the panel's own. The cards in the lanes stay as they are.
- **The launch checks.** `braid launch <id> --role sprinter --thread <pm>`:
  - warns on standard error, and still prints the launch, when no plan that is neither done nor stopped has that thread ("no running programme has this PM thread, so the board ties this sprinter to none");
  - refuses (exit 1, nothing started) when the braid's branch is checked out in a worktree (`git worktree list --porcelain`), naming the folder and how to free it: the worker would fail on `git switch` (idea 2026-12-06-fn1w).
- **braid-pm "Fast lane":** sprinters need no plan row and no `PM-run` line; step 1 pushes the story's branch without keeping it checked out (remove the worktree, or detach it, before the launch). The fast-lane reference says the same where it describes the PM's side, if it does.
- **Docs:** `docs/board.md` (Programmes: the Sprinters section and how a sprinter belongs to a programme), `docs/cli.md` (`braid launch --role sprinter`'s new warning and refusal, `--to pm`'s fallback, `braid clean`'s retention), a decision in `docs/decisions.md` (the launch record is the link; why not the brief line or a row), the README's fast-lane line if it changes.

## Already decided

- The user (2026-12-05): small sprinters don't take rows among the big braids; they show in their own section, collapsed by default.
- The PM's interim manual steps (a `(sprinter)` plan row and the `PM-run` line in the brief) stay until this braid lands; after it they go. Existing rows and lines keep working: a row wins over a record, a brief line over a record.
- The link is the existing launch record (`.braid/reviews.json`, local to the machine whose main checkout the PM and board use). No new file, branch or brief field; `braid launch` writes nothing into the brief.
- The PM thread match is exact: a sprinter launched under a PM thread that the plan no longer names (a replaced PM) belongs to no programme. Acceptable; noted under Out of scope.
- The section's content (running, waiting for the user's merge, done today; item, title, thread) is from the outline; the mockup round decides its look.
- Related to 0139 (Skills diet 2, `plan/skills-diet-2`): both edit skills; this braid merges first, 0139 rebuilds on it.
- Related to 0141 (Metrics page opens ten times faster): runs in metrics code only; no shared files expected. If `src/trace/record.ts` conflicts, the later one merges `main` in.
- Related to 0104 (Fast fixes and bounded threads, Done) and 0133 (Live checks in a clean subagent, Done): the fast lane and the case that showed the gap.

## Out of scope

- A replaced PM thread re-adopting older sprinters, and sprinter records across machines.
- Changing the fast lane itself (cap, review rounds, the sprinter's skill text beyond the PM's side).
- Removing the interim rows from the programme's plan: that is the PM's file.
- Warning on `braid launch --role worker` for a branch checked out elsewhere (only the sprinter launch here).

## Failure modes and regression tests (tier L)

- A braid with a plan row in one programme and a sprinter record for another PM: the row wins everywhere (test).
- A sprinter record whose PM thread no plan names, or whose plan is done or stopped: no programme, no escalation to that thread, launch warns (test).
- An older record without `role` or `pm`: read as before, ties to nothing (test).
- `--to pm` with neither a line nor a record still refuses, opening nothing (test kept).
- `braid clean` after a sprinter's merge: the record stays until the next day, then goes; the cap frees its slot at the merge (tests).
- The programme hold: `braid pause --programme` reaches an open sprinter item without a row, and Go releases it (test).
- The branch-checked-out refusal starts nothing (no record, no stdout JSON) and the message names the folder (test).

## Converge (ui)

Before building the section, the worker makes a mockup on realistic test data (one programme with three sprinters: running, waiting for merge, done today; collapsed and opened; desktop and phone width), adds it under `docs/design/board-mockups/`, and stops. The coordinator shows it to the PM, who forwards it to the user. Only after approval is the section built. The non-UI changes may be built before or during that wait.

## Plan

1. Mockup `docs/design/board-mockups/sprinters.html` on test data (one programme, three sprinters: running, waiting for merge, done today; an interim-row sprinter; collapsed and opened; desktop panel, details and phone). Stop for the user's verdict.
2. `src/board/programme-of.ts` (name to settle): `programmeOfBraid(braid, plans, records)`: a plan row first, else the newest sprinter record whose `pm` is the `thread` of a plan neither done nor stopped. Move `pmThreadOf`, `runByProgramme`, `openBraids`, `programmeMap`, `t3-requests` `pmThreadOf`/`whoLine`, `model` (`nudgeOf`, the 🧭 tag), `remind` and `programme` onto it; the board passes the records it already reads, the CLI paths `loadReviews`. A unit test per behaviour with a record and no row, run once on the old code to show it failing.
3. `requests.ts` `pmOfBraid`: fall back to the newest sprinter record; refusal names both sources.
4. `clean.ts`: keep a sprinter record until the day after its PR merged (fixed clock in tests); the cap counts items not Done.
5. `launch.ts` sprinter: stderr warning when no running plan has the thread; refuse (exit 1, nothing recorded or printed) when `git worktree list --porcelain` has the braid's branch checked out.
6. After approval: the programme model's `sprinters` list (id, title, thread link, state) and the section in `web/src/App.tsx` (card, details, phone strip), screenshots under `run/`.
7. braid-pm "Fast lane" and the fast-lane reference; docs (`board.md`, `cli.md`, `decisions.md`, README if needed); gate; report.

## Completion

- [ ] A sprinter item with no plan row and no `PM-run` line belongs to the programme whose running plan names its PM thread, for every behaviour a plan row gives: stall and reminder escalation, limit-pause resume through the PM, forwarded handovers in the panel, the programme hold, the 🧭 tag, `whoLine` and the trace's programme
  Proof: unit tests per behaviour with a sprinter record and no row (each fails on `main`'s code: show one failing before the change in the log); the row-wins and no-plan cases above pass.
- [ ] `braid ask --to pm` and `braid handover --to pm` on a sprinter item without the `PM-run` line address the PM from the launch record; with neither, the refusal stays
  Proof: command tests in a temporary repository with a recorded sprinter: the request's `pm` is the recorded thread; without a record, exit 1 and nothing opened.
- [ ] The programme panel and its details show a Sprinters section, collapsed by default, with the count and each sprinter's id, title, thread link and state (running, waiting for the user's merge, done today); a sprinter with an interim row shows once
  Proof: model tests for the section's items and states; the approved mockup in `docs/design/board-mockups/`; the built panel on the demo or test data at desktop and phone width, screenshots under the item's `run/` folder, collapsed and opened.
- [ ] `braid clean` keeps a merged sprinter's record until the day after the merge, and the cap of three frees the slot at the merge
  Proof: clean and launch tests with a fixed clock: same day kept, next day dropped; a fourth launch allowed after one merge.
- [ ] `braid launch --role sprinter` warns when no running plan has the PM thread, and refuses, starting nothing, when the braid's branch is checked out in a worktree
  Proof: launch tests in a temporary repository: a warning on stderr with the JSON still printed; with `git worktree add` on the branch, exit 1, the folder named, no record and no JSON.
- [ ] The braid-pm skill's "Fast lane" says sprinters need no plan row and no `PM-run` line, and that the story's branch is not left checked out before the launch
  Proof: the diff of `.agents/skills/braid-pm/SKILL.md` (and the fast-lane reference if it describes the PM's side); the skill tests in the gate pass.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
