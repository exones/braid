---
id: '0187/D'
title: "Board leftovers"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 40
---

## Goal

Fix the leftovers triage.md assigns to 0187/D: the board. `braid board service remove` and a hand-started board (th6n), the demo board's Metrics page reading the real trace database (77go), FYI pushes saying "The PM asks you:" (b0ck), failed PM turns re-arming the nudge (zbia), "Running despite the hold" on an unstarted braid (0f35), a taken braid sitting in Queued (bzh6), Go all sending "put back" (gbx9), "Continue <n> how?" wording (qrhj), the Hold all form's count (z3uv), `braid usage --source t3`'s unknown provider (d6ak), Metrics page markers and denominators (4ztj). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: 11 leftovers, about 9 h by triage.md's estimates.

## Start here

- `braids/0187-sweep-2-the-small-unowned-fixes/triage.md`: the rows with verdict `keep → 0187/D`, the list for this strand, each with its evidence on main at 306e79617.
- `braid inbox show <id>` for each: the full text, source and links (once taken, `braid inbox --all` finds them).
- `src/board/queuewake.ts`, `src/board/holdall.ts`: gbx9's race was seen once in six Go alls; reproduce it in a test before fixing.

## Change

- The files each leftover names. One commit per leftover or per group of related ones, its message naming the leftover ids.


## Already decided

- See the parent brief (0187): the triage is settled; a listed leftover that turns out bigger than about 2 h, or already fixed, is not fixed here: the report says so with why (re-route, propose, or closed with evidence).
- d6ak: take the provider from T3's thread list (`providerInstanceId`), as the trace reader does (src/usage/t3db.ts).
- 77go matters for privacy: demo-board screenshots go into public PRs.
- Wording and count fixes only; no new board layout (no `ui` label): screenshots of changed text in report.md.

## Out of scope

- Leftovers not assigned to this strand. Skills, AGENTS.md, CLAUDE.md, BRAID.md. f9y0, pruw, sqmn and sbie (0097's).

## Plan

One commit per leftover, test first where a test can show it (red on 1013ec94, then green):
th6n `remove` reports a still-held port; 77go the demo's Metrics API and warm-up read no trace data; b0ck FYI push bodies drop the ask words; zbia the failed flag is compared only once a turn ended, plan.state joins the fingerprint; 0f35 "May run despite the hold" unless it works; bzh6 the board watches `pm/*` refs; gbx9 the plan read carries its tip (suspected race: the line is read before the waker's rev-parse; reproduce first); qrhj running braid out of the PM's list, sentence case; z3uv the form says open braids and running told; d6ak provider from the provider thread's `providerInstanceId`, docs line on subagent calls; 4ztj marker labels on separate rows, cold share over per-call rows only.

## Completion

- [x] Each leftover assigned to 0187/D is fixed, or the report says why not and where it goes
  Proof: report.md maps every assigned id to its commit, or to its reason and new verdict; the count (11) matches triage.md.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code for the behaviour fixes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
