---
id: '0135/D'
title: "Room for new braids, and the skills"
status: To Do
labels: ["kind:story", "tier:L", "ask:process"]
dependencies: ['0135/C']
order: 40
---

## Goal

The PM and the coordinators work with the scheduler: the PM starts a new braid only when there is room on the coordinator's provider (no fixed braid count), and coordinators, sprinters and workers know that `braid launch` may answer "queued" (exit 4), end their turn and relaunch when the board wakes them.

Expected size: about 250 lines in 8 files (a command and skill text).

## Start here

- `.agents/skills/braid-pm/SKILL.md` ("Running", step 1: "Ready braids, up to the limit. The limit is 2") and `references/plan-format.md` (`limit`).
- `.agents/skills/braid/SKILL.md` ("Launch a subagent", "Run an item", "Launched by a PM") and `references/limits.md`, `references/fast-lane.md`.
- `.agents/skills/braid-worker/SKILL.md` where a worker launches a researcher (researchers are never queued; check nothing changes).
- 0135/C's queued exit and wake text.

## Change

- `braid pace room [--role coordinator]`: exit 0 and one line ("room: 2 slots free on Claude_Everix, nothing queued") or exit 4 and why ("no room: 3 of 3 slots in use, 2 queued; the next free slot goes to 0137/B"); in `shadow` it answers the same and logs it, with `off` it always says room.
- braid-pm: start a ready braid when `braid pace room` says room, in the plan's order; the plan's `limit`, when the user set one, is a cap on top; drop the default of 2. On no room, end the turn; the board's wake or the next coordinator report brings the PM back.
- braid: in "Launch a subagent", exit 4 means queued for pace: say so in one line, end the turn, and on the board's `Wake: … has a slot` run the same `braid launch` again; never retry in a loop. In `references/limits.md`, the pace beside the threshold pause, and that the threshold is the machine's (`braid limits set`), not `BRAID.md`'s (the user's point 1). In `references/fast-lane.md`, a sprinter's queued worker the same way.
- From the spike (the braid's S9, S10; 0135/F case 11): `braid pace room` counts a braid started in the last hour with no worker yet as holding a slot of its worker's provider; the skills say the PM reads the programme's slots (0171) first, then room; the two waits are named "waiting for the PM" and "waiting for a slot".
- Shared: the skills every coordinator, PM and sprinter reads.

## Already decided

- The braid's decision 14: `limit` stays readable and is a cap only when the user set it. The programme's slots in use stay 0171's decision 3 (Working braids, waits included; Queued and Held take none); `braid pace room` answers for the braid's first worker, since the coordinator takes no agent slot (the settled model, 2026-12-22).
- Skill changes are made because the user asked for this goal; the user merges them with the final PR (AGENTS.md).

## Out of scope

- Changing the fast lane's cap of three sprinters per PM.
- Any change to holds or the threshold pause texts.

## Completion

- [ ] `braid pace room` answers room or no room with the reason, per mode
  Proof: command tests: free slot and empty queue (room), a queue on the provider (no room even with a free slot), `off` (room), shadow (logged).
- [ ] braid-pm starts braids by room, with no fixed count left, and the plan's `limit` is a cap only when set
  Proof: the skill diff; `rg -n "limit is 2"` over `.agents/skills` finds nothing.
- [ ] The braid skill and its references tell coordinators, sprinters and workers what exit 4 means and what to do on the wake
  Proof: the skill diff; the skills' own tests (`scripts/Test-Pester.ps1` and the skill checks in the gate) pass.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes (tier L, agent instructions): a coordinator that polls `braid launch` in a loop instead of ending its turn; a PM that reads "no room" as a hold; a worker that queues a researcher (never queued); old plans with `limit: 2` keep working as a cap.
