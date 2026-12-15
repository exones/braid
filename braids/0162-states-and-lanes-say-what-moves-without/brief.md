---
id: '0162'
title: "States and lanes say what moves without you"
status: In Progress
labels: ["kind:story", "tier:L"]
dependencies: []
related: ['0145', '0086', '0015', '0089']
delivery: epic
autonomy: free
---

## Goal

braid's item states and the board's lanes say at a glance what will move without the user, now that programmes advance on their own. Today the user can't tell parked, held and queued items apart (inbox idea 2026-12-15-qeby): To Do mixes outlines with ready plans, plan rows say `planned` for both, and the board's Queued lane (0145) means "started, waiting mid-way", the opposite of what the user means by queued. For the user, as CTO of a programme run by the PM.

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b).

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Already decided

Decided by the user (2026-12-15, in the PM thread, from the PM's state diagram); binding:

1. **States and the events that move them.**
   - Backlog (an idea or an outline) → Planned on "plan approved" (the user); Planned → Backlog (the user).
   - Planned (plan approved, not queued) → Queued (the user); Queued → Planned (the user).
   - Queued (in the line, in order) → Working automatically when a slot is free and usage allows. Queued is the only place the automatic runner (the PM's auto-advance) starts work from, in the order set.
   - Working → Needs You on a question, a PR ready to merge, or a stall alarm (automatic). Needs You → Working when the user answers or asks for changes. Needs You → Done when the user merges the final PR. Working → Done also happens automatically when an agent merges under the braid's preset.
   - Queued or Working → Held on a hold (the user, the PM) or a usage limit (automatic). Held → back where it was on release by the user, or automatically when the usage window resets.
   - Any state → Dropped (the user).
2. **"Waiting" is not a lane.** A started item that waits for the PM's go, another braid, CI or a time stays in Working, with a badge such as "waits on 0158 / the PM / until 14:00". Today's Queued lane (0145) becomes that badge.
3. **Six lanes**, each answering "will it move without you?": Needs You, Working, Queued (numbered, next in line), Held (who held it, why, what releases it), Not started (two sections: Planned on top, Backlog below), Done (collapsed).
4. **To Review is merged into Needs You.** A PR to merge and a question are both Needs You; the card says which.
5. **A held item remembers where it came from**; release returns it there. Unqueue is not a hold: it moves a Queued item back to Planned, keeping its plan.
6. **Plan rows** use `backlog · planned · queued · running · held · done · dropped`. The PM's auto-advance reads only Queued.
7. **Command names, each named after the state it moves to** (answer fancy-otter-4xu5, 1):
   - `braid queue <n> [--at k]` (Planned → Queued); `braid unqueue <n>` (Queued → Planned); `braid queue` lists the line; `braid queue --order a,b,c` reorders it.
   - `braid backlog <n>` (Planned → Backlog).
   - `braid hold <n>` / `braid release <n>` (Queued or Working → Held → back where it was); `braid pause --hold` and `braid resume` keep working.
   - `braid drop <n> --why "<reason>"` (any state → Dropped); `braid drop <n> --undo` moves it back to Backlog; `braid list --dropped` lists the dropped items.
   - `braid wait <n> --for pm | --for <braid> | --until <time>` (agents: the mid-way wait, one verb for all three cases; the card shows "waits on the PM / 0162 / until 14:00"). It replaces `braid queue <n> "<what>" --for pm` and covers what `braid ask --to <braid>` and the timed self-wait do for this purpose; the old forms keep working and name the new one (answer round-pebble-f9l5, 1).
   - `braid ci <n>`: today's blocking braid-branch CI wait (`braid wait <n> [--timeout]`); the old form without `--for`/`--until` keeps working for a while and points to `braid ci`.
   - Board buttons: Queue, Unqueue, To backlog, Drop, Hold, Release, and Undo drop on a dropped card. There is no `braid go`.
8. **Stored statuses** in `brief.md` use the board's words: `Backlog`, `Planned`, `Working`, `Done`, `Dropped`. Old values keep reading: `Outline` → Backlog, `To Do` → Planned, `In Progress` → Working. Queued, Held and Needs You are not stored statuses.
9. **The queue is one ordered list in the programme's plan file** on `pm/<slug>` (a `queue:` list), not per-item records. The board reorders it by drag and drop inside Queued, and by dragging cards from Not started into Queued and back; each drop is one commit to `pm/<slug>`. `braid queue --order` writes the same list. The runner takes the first item when a slot frees and removes it from the list when it starts. A braid outside any programme has no queue.
10. **Holds move into git**: hold records live on `braid-requests` (per repository, so a single braid with no programme can be held too), like requests and waits. A programme hold is a hold record tagged with the programme. Hold text is public there, like requests: no paths, names or hosts. An old `.braid/pauses.json` keeps reading during the upgrade.
11. **Queue on an item inside a programme with a free slot starts it at once** (the PM's auto-advance takes it straight away).
12. Leftovers 2026-11-26-n6ai (programme stall words say running more narrowly than the card) and 2026-11-26-kmi7 (a programme can read stalled beside its braid's question) fold into 0162/D.
13. Skill changes (braid, braid-pm) are the user's to ask for and merge: strand 0162/F, whose PR the user merges (AGENTS.md); the coordinator doesn't merge it under the preset.

Proposed by the plan and accepted by the user (answer round-pebble-f9l5, 2 to 5):

14. **Limit pauses stay on the machine** (`.braid/pauses.json`); only holds move. A limit pause is a fact of one machine's provider accounts, written only by that machine's acting board, and its record carries provider instance names and usage figures that don't belong on a public branch. A hold over a limit pause still releases back to the limit pause while that lasts: the board reads both.
15. **A move made away from the brief's branch is recorded first, written down later.** `braid backlog`, `braid drop`, To backlog and Drop on the board act at once from any checkout as an event on `braid-requests` (as `started` already does, 0075), which wins over an older stored status; the brief's stored status catches up at the next commit on the branch that holds it (the coordinator's, or the docs strand's for items on `main`), and `braid check` names a brief that is behind. So the board never commits to `main` or a braid branch. `braid new` writes `Planned` (`Backlog` with `--status Backlog`); a coordinator sets `Planned` on a plan's approval.
16. (Replaced by 7: the mid-way wait is `braid wait --for/--until`, the CI wait `braid ci`.)
17. **The runner's take**: `braid queue --take [--programme <slug>]` prints the first braid of the line and removes it in one commit to `pm/<slug>`; a start (`braid launch`) of a braid still in the line removes it too. A braid in two programmes' rows is refused by `braid check --plan` as today.
18. **Old plan rows:** `waiting on user` and `ready to merge` read `running` (the lane shows Needs You), `stopped` reads `dropped`; `braid check --plan` notes them.
19. Dropped items show in the Done lane (no seventh lane), which gets a filter All / Merged / Dropped; a dropped card shows its why and an Undo drop button (back to Backlog).
20. On the phone, Queue / Unqueue and up/down on the card stand in for dragging.

- Related to 0145 (Queued lane, Done), 0086 (Held lane, Done) and 0015 (lanes design, `states.md`, Done): this braid reworks what they built; their records stay as they are, and `braids/0015-…/states.md` is history, not edited.
- Related to 0089 (braid website, on `braid/0089-braid-website-one-page-early-work`): its pictures are crops of the demo board; if they show the old lanes after this braid merges, new pictures are a leftover for the website, not a reason for either braid to wait.

## Out of scope

- Parallel strands (0011), and any runner outside the PM: Queued is read by the PM's auto-advance only; a braid outside a programme is started as today (the board's Start, `braid launch`).
- Moving limit pauses off the machine (proposal 14).
- Renaming the record branch `braid-requests` (a later braid may; nothing in 0162 is named after that).
- The website (0089).

## Completion

- [ ] Stored statuses read and write `Backlog`, `Planned`, `Working`, `Done`, `Dropped`; every older brief still reads
  Proof: 0162/A's tests on fixture briefs in today's words, and `braid check` on this repository's `braids/` passing unchanged.
- [ ] The board shows six lanes in this order: Needs You, Working, Queued (numbered), Held, Not started (Planned, then Backlog), Done; a PR to merge and a question both sit in Needs You, the card saying which
  Proof: the demo board's screenshots in docs/board.md and the model tests of 0162/D.
- [ ] Each state moves only on the events of "Already decided" 1, through the commands of 7 and the board buttons, and a held item returns where it was
  Proof: one test per transition, from the command or action to the state the board shows (0162/A to 0162/E).
- [ ] The queue is the plan file's `queue:` list: `braid queue`, `unqueue`, `--order`, `--take` and the board's drag and drop each write it as one commit to `pm/<slug>`; a braid outside a programme has none
  Proof: 0162/B's tests on a temporary repository with a `pm/<slug>` branch; 0162/E's drag-and-drop action tests.
- [ ] Dropped items: `braid drop --undo` returns one to Backlog, `braid list --dropped` lists them, and the Done lane's filter shows All, Merged or Dropped with the why on the card
  Proof: 0162/A's command tests; 0162/E's screenshots of each filter.
- [ ] The mid-way wait is `braid wait <n> --for pm|<braid>|--until <time>` and the CI wait `braid ci <n>`; every old form still works and names the new one
  Proof: 0162/B's tests, one per old form.
- [ ] Holds live on `braid-requests` and work for a braid with no programme; an old `.braid/pauses.json` hold still reads
  Proof: 0162/C's tests, including the upgrade fixture.
- [ ] A started braid that waits on purpose stays in Working with the waits badge; an open 0145 queued record reads as that badge
  Proof: 0162/D's upgrade test on a record written by today's `braid queue`.
- [ ] Plan rows read the new states, older row states still read, and the PM's auto-advance starts only Queued braids, in order, at once when a slot is free
  Proof: 0162/D's plan tests; 0162/F's skill text.
- [ ] Docs from BRAID.md `docs` are true for the new states, lanes and words
  Proof: 0162/G's report lists each doc checked as updated or unchanged.
