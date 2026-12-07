---
id: '0145'
title: "Queued: a braid waiting for its PM's go is not Working"
status: Outline
labels: ["kind:story"]
dependencies: []
related: ['0135', '0130', '0086', '0134']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-07: "It's still confusing and takes too much attention to understand what's going on because I have to go through the working threads and understand if they are actually working or idle and waiting. ... it's time for some queued story for PMs."

The board's Working lane (In Progress) should mean an agent is working on the braid now. A braid whose coordinator has ended its turn to wait for its PM's go shows as **Queued**, with what it waits for, since when and until when. The user sees at a glance what runs and what waits, without opening threads.

## What the PM found (2026-12-07, both projects on the board)

The In Progress lane held 8 cards; 2 had anything running:

| Braid | Board | Truth |
|---|---|---|
| everix 0022 | In Progress | working: a worker (0022/B) runs |
| everix 0056 | In Progress | working: coordinator watches a follow-up PR |
| everix 0070 (sprinter) | In Progress | turn ended, waits for CI on its PR, handed to its PM |
| everix 0044 | In Progress | idle: waits for the PM's go when a slot frees; timed wait until 2026-12-08 |
| everix 0027 | In Progress | idle since 2026-12-04: waits for the PM's go; timed wait until 2026-12-12 |
| everix 0054 | In Progress | idle: waits for the PM's go at the build slot; timed wait until 2026-12-12 |
| everix 0055 | In Progress | idle: the PM put it after the demo (2026-12-12); timed wait until then |
| agento 0117 | In Progress | postponed by the user; only its open PR keeps it there |

Coordinators already say what they wait for: their last message ends with "⏳ Waiting for the PM's go for <strand> ..." and they open a board *timed wait* (for example green-planet-ku97, mighty-monkey-zylb, snowy-lamp-pjxz) so the board does not flag them as stalled. The timed wait stops the stall flag but leaves the card in Working. Inbox idea 2026-12-07-ofrd has the same finding.

## Change (to settle at planning)

- **A Queued state for "waits for its PM's go".** Set when a coordinator under a PM ends its turn waiting for the PM's go (today: the timed wait it opens, or a new `braid wait --for pm` / `braid queue` command, to decide), lifted by the PM's go (`braid resume`, `braid launch`, or the go text). The card leaves Working and shows "queued · PM's go · since 2 d · until 12-12 · <reason in a few words>".
- **Working means alive.** A card is Working only while its coordinator, a worker, a reviewer or a checker of it runs, or it watches a PR or CI. A braid whose only activity is an open PR waiting for the user (0117) is not Working either; where it goes (To Review, Held, its own mark) is a planning question.
- **The PM's view.** The programme card counts running / queued / held, and the PM's digest names the queued braids with what each waits for, so the PM can see who waits on it.
- **Held stays held.** Held is the user's (or PM's) decision with no automatic end; Queued is "ready, waiting for a slot or a go". The board keeps them apart, as 0135 decided for its own scheduler queue.

## Already decided

- This is a story, before 0135. 0135 (Work at the pace of the usage) later adds the scheduler's own queued reason (pace, provider, place in line) to the same state; this story builds the state with the PM's go as its first reason and must not block that. Read 0135's brief ("Held is not queued", "Two kinds of waiting") before planning.
- UI change: mockups first on test data; the user reviews the design before building.
- Works for both projects on the board (agento and everix4) and for sprinters (0134).

## Open questions

- Is Queued a lane of its own, a section in Working, or a mark on the card? How it sits with 0086's lanes (Held lane, Hold all) and 0130's Planning.
- How the board knows: an explicit record written by the coordinator (preferred: the board reads records, not chat), or reading the timed wait's reason.
- Where a waiting-on-CI braid (0070) and a postponed open PR (0117) go.
- Does the stall nudge skip queued braids, and does a queued braid past its "until" time ask the PM?

## Size

Expected: one story, tier M or L (board lanes, a record, coordinator and PM skill lines, docs). Planned by a coordinator under the PM; the plan goes to the user.
