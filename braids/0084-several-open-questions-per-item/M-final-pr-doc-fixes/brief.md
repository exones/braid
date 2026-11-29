---
id: '0084/M'
title: "Final PR doc fixes"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 70
---

## Goal

Fix the docs findings of the review of the braid's final PR #412 (https://github.com/exones/braid/pull/412#issuecomment-7254973113), so the braid's docs box holds.

Expected size: about 15 lines in 4 files.

## Start here

- The review comment above: two blocking findings and four non-blocking suggestions.
- `src/braids/requests.ts` (around lines 433 and 614: the fixed reasons a delivery mark can record), `src/notify/message.ts` (`sequenceOf`).

## Change

- `docs/braids-format.md:180`, `docs/board.md:47` and the comment at `src/braids/requests.ts:433`: list every fixed reason the code records, `recorded in that thread` included.
- `docs/board.md:609`: the push sequence ID as the code builds it (`braid-<repo>-<id>-<code>`), as the later paragraph says.
- The review's four non-blocking suggestions where they are wording in docs or comments.
- Two stale lines noted in the braid's report: 0084/K's `report.md` mentions a removed row mark; the comment in `web/src/Questions.tsx` says "looks and FYIs left out" (FYIs only).

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided": it is binding.

## Out of scope

- Any behaviour change.

## Plan

Wording only, in docs and comments: the two blocking findings, the four suggestions, the two stale lines. Check each against the code first. Then the gate, report and PR.

## Completion

- [x] The two blocking doc findings and the stale lines are fixed; the suggestions taken or listed in report.md
- [x] The gate command from BRAID.md passes
- [x] report.md written
