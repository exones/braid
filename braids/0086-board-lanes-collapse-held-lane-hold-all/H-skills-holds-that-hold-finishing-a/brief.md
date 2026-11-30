---
id: '0086/H'
title: "Skills: holds that hold, finishing a programme"
status: To Do
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0086/C', '0086/E', '0086/F', '0086/G', '0086/J', '0086/K']
order: 80
---

## Goal

The braid skills match what 0086 built, in as few words as possible ("don't overblow skills, try to see how to make easier"): a hold text from the board is stronger than any queued or woken work, and every agent answers it with its own `Held:` line; the PM records a programme's hold where the board reads it (`braid pause --programme`), not in the plan file; and the PM asks once to close a finished programme, which the user closes.

Expected size: about 80 lines changed in 6 files.

## Start here

- Idea 2026-11-25-b1yb on branch `braid-inbox` (`ideas/2026-11-25-b1yb.md`): the five causes of a hold that didn't hold; causes 1 to 3 and 5 are what agents do with a hold.
- 0086/C's, 0086/E's, 0086/F's and 0086/G's `report.md`: the commands, the hold and go texts, the `Held:` reply, the close.
- `.agents/skills/braid/SKILL.md` and `.agents/skills/braid/references/autonomy.md` ("Hold"), `.agents/skills/braid/references/limits.md` (how the pause texts are handled: the hold texts follow the same pattern), `.agents/skills/braid-worker/SKILL.md` (the pause text), `.agents/skills/braid-reviewer/SKILL.md` and `.agents/skills/braid-researcher/SKILL.md` (whether they need a line), `.agents/skills/braid-pm/SKILL.md` and its references (holds: `hold:` and `state: held` in the plan; finishing).

## Change

- Coordinator, worker, reviewer, researcher: on the board's hold text, do what it says and end the turn with its `Held:` line; until Go, a wake (a PR watch, a queued message, a task result) is noted and the turn ends; Go is the board's go text or the user's own word. A hold from the user in chat is recorded with `braid pause --hold`.
- PM: a programme's hold is `braid pause --programme <slug> --hold "<words>"` and its go `braid resume --programme <slug>`; the plan's `hold:` and `state: held` are no longer written; row states are no longer hand-kept beyond `dropped` and `stopped`; when every row is done, ask the user once to close the programme (`braid ask pm/<slug>` with Close and Not yet), and the close is the user's.
- Keep each change to the lines that must change; remove rules these replace.

## Already decided
- From the 0086/J review (#423): the board's reminder no longer says "Gentle hourly reminder" (reminders now come after 1 h, then 3 h, then every 6 h); the braid and braid-pm skills that look for that wording must match the new reminder text.
- From 0086/J (#423): a turn of 60 minutes or more gets a Long turn mark and a push; the worker, coordinator and PM skills should say to declare a long job (a full gate, a long build or test run) with `braid long` first, so it isn't marked.
- From the 0086/D re-check (#421): a forwarded handover on a held braid has a Merge button, as Q1 allows, but the board's merge message reaches the coordinator at once; the coordinator skill should say that a merge asked while the braid is held waits for Go or the resume.
- From the 0086/C review (#415): `braid pause --programme` can't hold a programme with no open braid; until the CLI can, the PM keeps writing the plan's `hold:` for that case only (0086/G settles the board side).

- Skill changes are made only because the user asked for them (this goal); the user merges them. This strand's PR into the braid branch goes to the PM and the user, not merged under the preset.
- Texts the board sends are self-contained; the skills only say to follow them.

## Out of scope

- Any product code. `AGENTS.md`, `CLAUDE.md`, `BRAID.md`.

## Completion

- [ ] The coordinator, worker, reviewer and researcher skills say that a hold text wins over queued or woken work and how to answer it
- [ ] The PM skill records programme holds with `braid pause --programme`, keeps no hand-kept row states but dropped and stopped, and asks once to close a finished programme
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
