---
id: '0088/L'
title: "clean lets go of a folder only finished records hold"
status: Backlog
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0088/K']
order: 35
---

## Goal

`braid clean` removes a finished checkout that only old, finished records still point at. Today two such records on one folder hold each other for good, and a finished child's folder can wait a run because another record keeps it. Leftover 2026-12-13-w7fx.

## Already known

- The work is done and reviewed clean as 0187/H: branch `braid/0187/H-clean-lets-go-of-finished-records` at 76dfc6f8, closed without merging as PR #669 on the PM's word. Rebuild it on top of 0088/K instead of writing it again.
- What to carry over: https://github.com/exones/braid/pull/669#issuecomment-7973363705, and the four wording corrections in https://github.com/exones/braid/pull/669#issuecomment-7973341256.
- It amends D0159.1; `docs/decisions-history.md` conflicted with newer work.
- It lets clean delete more, so it comes only after 0088/K (braid clean never removes a folder an idle T3 thread still has), which repairs what protects idle threads' folders.
- A data case (the PM, 2026-12-23): its request goes to the PM before the merge, with what is deleted that stays today.

## Open questions

- Which of its checks does 0088/K make redundant or change?
