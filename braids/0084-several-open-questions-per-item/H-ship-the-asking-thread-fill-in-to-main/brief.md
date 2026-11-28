---
id: '0084/H'
title: "Ship the asking-thread fill-in to main early"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 36
---

## Goal

Ship to `main` early the part of 0084/G that removes the cause of the undelivered answers: `braid ask` and `braid handover` without `--thread` take the asking thread from the environment (`T3CODE_THREAD_ID`), and with neither they open the request with a loud warning. Found on another project, where a coordinator's `braid ask` without `--thread` left three requests with no asking thread, so the board had nobody to wake and their answers never arrived (orange-lantern-3id7, sleepy-camel-bspv, gentle-carrot-b61k).

Expected size: about 80 lines in 4 files, tests included.

## Start here

- 0084/G's commit bcaaa28d on `braid/0084/G-requests-always-reach-their-reader` (range 7240e9d6..bcaaa28d): the thread fill-in and warning in `src/commands/requests.ts` (`braid ask`, `braid handover`), its tests, and the docs lines in `docs/cli.md`. Only that part ships here; the delivery marks, the board's "answer not delivered" and the PM copy build on 0084/C and stay in 0084/G.
- `main` doesn't have 0084/C, so port the part by hand onto `main`'s code; don't cherry-pick the range.

## Change

- This strand's branch is cut from `origin/main`. Port, with tests: `braid ask` and `braid handover` (and the PM's `--by pm` asks) without `--thread` take it from `T3CODE_THREAD_ID` when set; with neither, the request still opens and stderr carries a loud warning naming it and saying to withdraw it and ask again with `--thread <id>`; a timed wait (`--to self`) is exempt.
- `docs/cli.md`: the `braid ask` and `braid handover` rows say so.
- No `braids/` files in this PR: no plan, log, report or ticked boxes on this branch; your final message is the report, and the coordinator records it.

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided" on the braid branch: it is binding.
- A warning, not a refusal, because a person may ask by hand from a terminal; timed waits exempt (the coordinator, logged on 0084).
- Only `T3CODE_THREAD_ID` is read; never guess a thread.

## Out of scope

- The delivery marks, retries, "answer not delivered" on the board, the copy to the forwarding PM (0084/G).

## Completion

- [ ] A PR into `main` from this branch carries the thread fill-in and the warning, and nothing from `braids/`
- [ ] Tests: `braid ask` and `braid handover` with `T3CODE_THREAD_ID` set record that thread; with neither, the request opens with the warning; a timed wait gives no warning
- [ ] The gate command from BRAID.md passes
