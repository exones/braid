---
id: '0153'
title: "One bad brief doesn't stop braid commands on other braids"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0148', '0150']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane, a follow-up to 0150 (#540). In a large project, one braid's nine strand briefs on `main` carry `status: In Review`, which braid doesn't accept. Since 0150 the board shows the rest of the project, but the CLI still refuses to work on any other braid whose branch carries those briefs: `braid status 0028` prints "not ready: braid check reports 9 errors (first: braids/0077-…/A-…/brief.md: line 4: status must be one of Outline, To Do, In Progress, Done; got: In Review)", and `launch`, `ask`, `accept`, `start` and `status` fail the same way for every braid that merged main. One `accept` merged a PR and then stopped; its coordinator wrote the acceptance by hand. The user decided for 0150: "We can show those bad briefs in Needs You lane because it basically needs us. So we do the best effort to read what we can."

After this story, a command about one braid or strand (`status <id>`, `view`, `launch`, `ask`, `answer`, `accept`, `start`, `forward`, `handover`, `note --from`, `strand new`, `edit` and the like) works when other items can't be read: it prints one warning line naming the unreadable items and `braid check`, and goes on. It still fails, as today, when the item it acts on (or its braid, for a strand) can't be read, and `braid check` stays strict and still exits non-zero.

## Already decided

- Reuse 0150's best-effort loader (the `keep` flag and stand-in items) for these commands; only `FormatError` is tolerated, as in 0148 and 0150. Any other error still fails.
- The readiness "check" problem becomes a warning for per-item commands, not a refusal; other readiness problems (no BRAID.md, no braids/) keep refusing.
- An unreadable item is never written to, merged, launched or accepted, and never read from its branch copy (as 0148 and 0150 decided).
- `braid check` unchanged. `braid list` and bare `braid status`: show the readable items and the unreadable ones marked as such (leftover 2026-12-11-c3qh), if that stays small; otherwise leave them strict and say so in the report.
- Write the rule in `docs/cli.md` (or where readiness is described) and a decision row in `docs/decisions.md`.

## Completion

- [x] `status`, `launch`, `ask`, `accept` and `start` on a readable braid work in a project where another braid's strands can't be read, with one warning line
  Proof: CLI tests on a fixture (a braid with an In Review strand, another readable braid), failing on the old code.
- [x] A command on the unreadable item itself still fails with the reason; `braid check` still fails
  Proof: tests on both.
- [x] Docs and decisions say so
  Proof: the diff of the docs and `docs/decisions.md` in the PR.
- [x] report.md written: what changed, Verified, Assumed or not checked
  Proof: report.md in the PR, with ## Verified and ## Assumed or not checked.
