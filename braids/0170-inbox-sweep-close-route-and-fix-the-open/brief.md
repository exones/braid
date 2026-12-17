---
id: '0170'
title: "Inbox sweep: close, route and fix the open leftovers"
status: Working
labels: ["sweep"]
dependencies: []
related: ['0094', '0098', '0097', '0099', '0036', '0092']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, plan row P72. Sweep the open leftovers in braid's inbox (273 on 2026-12-16, `braid inbox --leftovers --no-fetch`): small review and live-check gaps from earlier braids. Each one is closed (already fixed, with the commit or the current code as evidence, or no longer true, with a one-line reason), routed to the planned braid of the programme that owns it (the PM is told which went where and passes it on), or fixed here in a few strands cut at real boundaries. Ideas (kind idea) are not leftovers and stay untouched.

A user can try after it: `braid inbox --leftovers` is short and current, and the fixed gaps are gone from the board and the CLI.

## Already decided

- The user, 2026-12-16 ("Lazy spoon A"): plan the sweep now, run it after the weekly reset (Claude weekly resets 2026-12-17 07:00). The work starts only when the user queues it and the PM sends the start.
- Programme rule (the user, 2026-11-22): "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests". Fixes here are small and local; no new states or record kinds.
- Triage first (0170/A): one table, `triage.md` in 0170/A's folder, decides each open leftover's verdict and, for the ones fixed here, which strand. The fix strands (B to E) take their lists from it. The coordinator applies the table to the inbox after 0170/A merges, with `braid inbox drop` (closed), `braid inbox take --into <owner braid>` (routed) and `braid inbox take --into 0170` (fixed here); `braid inbox reopen` undoes any of them.
- Owners for routing (all Planned or Backlog and held; this braid doesn't edit their briefs, the PM passes the list on): 0094 (Repeated agent steps done by code: holds and wakes reaching agents by code, merge main into a braid branch, the must-reach-the-user gate), 0098 (Board and CLI polish: slow commands, `braid clean`/`status` speed, one git runner, CLI and board agreeing), 0097 (The board never waits on git or t3: board git and t3 calls off the main thread), 0099 (The machine stays healthy: cleanup vs T3, disk), 0036 (Coordinator polish: coordinator behaviour), 0092 (Shorter skills: skill wording and rules into code).
- Changes to `.agents/skills/`, `AGENTS.md`, `CLAUDE.md` or `BRAID.md` are out of scope (AGENTS.md; the PM's brief): leftovers about them route to 0092 (skill text, rules into code) or 0036 (coordinator behaviour).
- A leftover too big for a fix strand (more than about a day, a new design, a data-format change, a user decision) with no owner above goes to the PM as a proposal for its plan; it is not fixed here.
- Related to 0094, 0098, 0097, 0099, 0036 and 0092 (all held): they share the leftovers routed to them; this braid only routes, they plan and fix. No order between them.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Completion

- [x] Every leftover open when 0170/A starts has one verdict in `triage.md` (closed fixed, closed obsolete, routed to an owner braid, fixed in a named strand, or proposed to the PM), and the inbox reflects it
  Proof: `braid inbox --leftovers --no-fetch` after the last fix strand merges lists only leftovers noted after 0170/A's cut, each other id appears in `triage.md`; a script count of `triage.md` rows equals the open count at the cut.
- [x] Every "closed fixed" row names its evidence (a commit sha or a file and line on main), and a sample checks out
  Proof: the reviewer of 0170/A re-checks at least 15 random "fixed" rows against main; the count checked and any wrong ones are in its review comment.
- [x] The PM has the routing list (leftover id, title, owner braid, one-line note) for every routed leftover
  Proof: the message to the PM thread, and `braid inbox --all` showing each routed id taken into its owner.
- [x] The leftovers assigned to strands B to E are fixed, or listed in that strand's report as not fixed with why and re-routed
  Proof: each strand's report maps every assigned id to its commit or its reason; the final PR's CI is green.
- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0170/E's report.md (`## Docs`) lists each doc checked as updated or unchanged (0170/F was folded into 0170/E at the PM's request).
