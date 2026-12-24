---
id: '0195'
title: "A PM with a long message queue clears it in one turn"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A PM whose thread has many messages waiting reads them all in one turn, instead of one turn per message, so the user's messages and the newest news don't wait for hours behind old ones.

On 2026-12-23 one PM had 58 messages waiting, the oldest over 8 hours old. Its first 11 turns after an internet outage went to reports of small helper tasks from before the outage, while three messages of the user waited. The user: "it's been like this for several times already".

## Start here

- `.agents/skills/braid-pm/SKILL.md`, "Running", item 7 ("Wait") and item 8 ("The board's messages").
- `t3_queue`, a T3 tool: `list` (without `threadId`: the own thread; pages with `cursor`), `read`, `cancel`.

## Change

One new item in "Running", as close to 130 words as possible and at most about 160, in the skill's own style. It says:

- **When:** at every wake where more than one message waits in the PM's own queue, all of them together in this turn; also when the user or the board asks.
- **How:** note the start time. The user's messages first. Holds and pauses are applied before any launch, steer or merge. Then the rest by braid, acting only on each braid's newest state, after a look at what is still open. Decisions and merges keep their usual rules.
- **Cancel:** read a message in full, add it to a worklist file (run id, sender, what it asks, state; handles, PR heads and links exactly; the user's messages in their exact words, at the top), never overwriting open entries, then cancel it from the queue at once and work from the file. A message not read in full stays in the queue, as does any that may be the user's: `t3_queue` shows no sender or attachments, so a cancel could lose a screenshot. The user's are still read first and written to the file verbatim. A kept message arrives again later as its own turn; once handled (the file says it is done), it isn't acted on twice. The file lies where a compaction or a fresh session finds it, never in a commit; a hand-off names it while it has open entries. After a compaction the PM goes on from the file.
- **What arrived meanwhile:** before ending, list the queue once more and take in the user's messages and anything that changes an answer just given. The rest waits for the next turn, which again takes everything together. No repeated passes.
- **End** with one summary to the user.
- **Prevent:** a short command (an answer, a plan line, a request) is run in the PM's own turn, not by a helper.
- **Still growing:** when the queue is longer at the end of a turn than at its start, two turns in a row, the PM says so to the user in one line, with a proposal (fewer braids at once, or fewer messages from a named sender).

Nothing else in the skill changes. No code.

The PM changed this on 2026-12-23, after the brief was written (log, `Decided:`): when (every wake, not above 10), what arrived meanwhile (one more look, not up to three passes), still growing (new), cancel (after writing to the file, not after dealing with it; never one that may be the user's) and the length (was at most about 130 words).

## Plan

Add item 9 "Clear your queue" to "Running" in `.agents/skills/braid-pm/SKILL.md`; read it against the other Running items, "Fast lane", "Answering coordinators", "The digest", "Provider limits", "Hold", "Resuming" and the hand-off reference; write `report.md`; `braid check`; PR into `main`. No local tests or builds.

## Already decided

- The user, 2026-12-23: "A, start now", for the skill rule first and the board part as a braid of its own (idea 2026-12-23-ak0f). On what arrives meanwhile: "when you start the sweep, the Q messages continue to accumulate, and you should still read those that arrived after you started the sweep", with the start time noted at the beginning. Now met by the second look before ending and the next turn taking everything together (the PM, 2026-12-23; "What arrived meanwhile").
- For the whole programme: "don't overblow skills".
- It is a skill change the user asked for; the user merges it.

## Completion

- [x] The new item is in `.agents/skills/braid-pm/SKILL.md` and says the points under "Change" in at most about 160 words.
  Proof: the diff.
- [x] No other rule of the skill contradicts it.
  Proof: the review names the items it was read against (https://github.com/exones/braid/pull/729#issuecomment-8007484469).
- [ ] CI is green on Windows and Ubuntu at the final head.
  Proof: the run's link.

## Impact

- components: the braid-pm skill only.
- data, install, upgrade: none; it reaches a computer with the next install.
- docs: `docs/decisions.md` only if the review asks for it.
- client communication: after the merge the PM tells the running PMs.

## Autonomy

The project default. No local tests or builds: CI's full run at the final head stands in for the gate (the user, 2026-12-23: "Ci rule yes"). Temporary rules for this computer: stop no process, no scripts that list or watch all processes, no bursts of commands.
