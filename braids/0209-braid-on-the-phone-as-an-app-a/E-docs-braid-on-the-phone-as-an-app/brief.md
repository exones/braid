---
id: '0209/E'
title: "Docs: braid on the phone as an app"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0209/A', '0209/B', '0209/C', '0209/D']
order: 50
---

## Goal

The docs tell a new user how to get braid on the phone, and are true as a whole after this braid.

Expected size: about 200 lines in 8 files.

## Start here

- Everything the braid changed, from 0209/A on; the braid's brief and log; `docs` in `BRAID.md`.

## Change

- `README.md`: the app and its pushes in a few lines, with a new picture on sample data.
- `docs/getting-started.md`: "braid on your phone", from nothing to the first push: Tailscale, https and what it makes public, installing, notifications, Chrome's battery setting; ntfy as the other way.
- `docs/board.md`: "On the phone", "On Tailscale" and "Notifications" as one story; `docs/cli.md` and the help text.
- `docs/decisions.md`: how https works and what it makes public, braid's own push, the change to D0086.5, answers from a notification, what the user decided about ntfy.
- `docs/roadmap.md`: the state.

## Already decided

- iPhone: "should work, not tested".
- Nothing on how reliable ntfy or our own push is, beyond the trial week's numbers.

## Out of scope

- Skills, `AGENTS.md`, `BRAID.md`.

## Completion

- [ ] Every doc in `docs` of BRAID.md is checked against the whole braid
  Proof: report.md lists each as updated or unchanged.
- [ ] A reader who has only Tailscale gets to the first push with the getting-started page
  Proof: each command and button named there is compared with the built CLI's help and the demo board.
- [ ] No private name or address in a picture or an example
  Proof: the pictures come from the demo board; a search of the diff.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section.
- [ ] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
