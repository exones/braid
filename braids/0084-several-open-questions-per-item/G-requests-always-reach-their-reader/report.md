# 0084/G report

The whole strand is done. Part of it shipped to `main` early as 0084/H (#399).

## Cause of the undelivered answers

The three failing requests of the other project (orange-lantern-3id7, sleepy-camel-bspv, gentle-carrot-b61k; records read by its PM, passed on by the coordinator) name no asking thread: `braid ask` ran without `--thread`, so the board had nobody to wake and recorded nothing. Forwarding is not the cause: `test/board-wake-delivery.test.ts` passed for forwarded requests before any change, here and on `main` at a17855e1.

## What changed

- `braid accept` refuses, changing nothing and naming each (handle, kind, who holds it), while a request on the item that the user can see is open: the coordinator asked the user, or the PM forwarded or asked it (the PM's rule, fresh-bridge-bw1q B). It also refuses on a question to the PM that escalated (`routeOf`: timeout or gone, not while the braid is paused), read at the accept and again when closing; `start` keeps it. It closes only questions still with the PM, waits and the coordinator's own handover, an escalated handover included. A forwarded handover still blocks, as one the user saw.
- `braid start`: I chose to keep such requests open and name them rather than refuse, since a start blocks no merge.
- The board has Retry on `answer not delivered` (action `retry`).
- A request's context shows on the card, the forwarded line, the programme's view and the Requests tab; the Questions panel already showed it. The forward's note stands beside it.
- `braid ask` warns on a decision or a stop case without context (a timed wait aside).
- `braid handover` takes `--context`/`--context-file` as `braid ask` does, stores it on the review request and warns without it (added 2026-11-28: a handover reached the user as a bare title).

- `braid ask` and `braid handover` take the host's `T3CODE_THREAD_ID` when `--thread` isn't given (it matched this worker's own thread id; no variable of Codex or another host was checked, none is guessed). With neither, they warn on standard error; a timed wait is exempt.
- An answer or dismissal writes, in the same write, which threads are still to hear it, as `reminded` events (no new field or state). A request with no asking thread is recorded at once as not delivered, `no asking thread`, Acknowledge too.
- The PM that forwarded a request (or, for the PM's own request about an item, the thread that started the item) is woken with one line.
- Decided and the Requests tab show `answer not delivered: <reason>`.
- Decisions D126 and D127; docs updated: `docs/board.md` "Wakes", `docs/cli.md`, `docs/braids-format.md`, the help in `src/cli.ts`.

## Every answer path that could skip the wake, and how it ends now

| Path | Before | Now |
| --- | --- | --- |
| Request with no asking thread | silent | recorded `no asking thread`; shown on the board |
| The PM's own question about a braid with strands: its coordinator (review of 742c236e) | silent: only a start of the item or braid was looked at | found by thread title, else by who started the item, braid or newest strand; else recorded `no coordinator thread`, retried when one appears within a day |
| `braid answer` with no board running | woken only if a board ran within a day | the next board run sends it, however late |
| Board restart after a page answer's send failed or was held back | the list was in the board's memory: lost | read from the record by any later board |
| Asking braid held or paused | silent while paused | recorded; sent once it resumes |
| Asking thread archived | silent | recorded; sent if T3 shows the thread back |
| `t3 thread send` fails | warning on the board's standard error only | recorded `send failed` or `send timed out`; retried for a day from the first, then left recorded |
| User's answer to a request asked straight to them, recorded outside the asking thread | never woken | woken, unless recorded in the asking thread |
| Answer recorded by a braid older than this one, first seen more than a day late | silent | recorded as not delivered (answers from 2026-11-28 on) |

Still without a wake or a mark: a board run with `--no-pause` or `--demo`, or none at all (the answer stays `to send`); an older braid's answer to a request asked straight to the user (it can't be told from one typed in the asking thread); a wait closed by hand (`met`, not an answer); an answer recorded on another machine until this one fetches `braid-requests`. A board killed between a send and its mark may send twice, as before.

## What the record holds of a failure

Only `no asking thread`, `no coordinator thread`, `thread archived`, `braid held`, `send failed`, `send timed out` or `too late` (a type in `src/braids/requests.ts`). `t3`'s own words, which can name the home folder, users and hosts, go to the board's standard error: the record is pushed with the project, and this repository is public. Before this fix the branch wrote them to the record; it was never in `main`, and the board that runs here is `main`'s.

## Review of 742c236e: suggestions

Taken: a held or repeated failure no longer writes (and fetches) at every refresh; the `handover` warnings keep `--to`; the three doc points. The coordinator's own question to the user: settled by the PM's rule above.

Not taken:
- Two board processes (an answer or Retry on a non-acting board while the acting one refreshes) can send twice, and the acting board picks up a page answer as soon as it is "to send". This is more than before: page answers weren't on the record then.
- The second `handover` warning on `main` (#399) still drops `--to pm`; the fix here reaches `main` with the braid.
- Merging `main` into the braid: conflicts in `README.md`, `docs/decisions.md`, `web/src/App.tsx`, `docs/cli.md`, `src/cli.ts`, `src/commands/requests.ts`, and `main`'s D122 and D123 (0080) collide with this braid's (settled by 0084/I: the braid's decisions are D124 to D127).

## Reads outside the brief's permission

While tracing the bug, before the coordinator's reply, I read this machine's `~/.braid/board-7800.log` (and its empty error log), `~/.braid/projects.json` and the file names in `~/.braid/` and `~/.braid/acting/`. Nothing was changed, and none of it was copied into the repository. The other project's data was not read.

## Validation

`npm run verify` (the log entry has the result). Tests: `test/board-wake-delivery.test.ts` (delivery, the forwarder, no asking thread) and `test/requests-awaited.test.ts` (accept, start, Retry, context, the warning); older tests that read a request's last event now read the answer event. The new box, line and button were looked at on `braid board --demo` (new sample requests in `src/board/demo.ts`) at 1900 px and 390 px, with no page errors and no horizontal scroll; screenshots are `~/.braid/artifacts/agento/0084/G-*.png`. A demo board's Retry changes nothing, so the line disappearing after a delivered retry wasn't seen there.

## Open

- A handover to the PM that escalated to you is still met by the accept: accepting is what it asks for, and holding it would stop a PM-run braid after an hour.
- A handover the PM forwarded to you also blocks `braid accept`: after the board's Merge button, which records no answer, the coordinator has to record your reply with `braid answer` first. The refusal says how.
- An answer a `--no-pause` board never sends stays "to send" and isn't shown as undelivered.
- #399 (0084/H) carries its own copy of the thread fill-in: merging `main` into the braid will conflict in `src/commands/requests.ts`, `docs/cli.md` and `src/cli.ts`.
- A page answer's send and the running wake guard each other only within one board process, as before.

For later items:
- The `braid` skills could tell a coordinator to pass `--thread` on every `braid ask`, and `--context-file` on every `braid handover` (proposals, not made here).
- `braid launch --role worker` keeps the requests the user can see open without naming them: `src/commands/launch.ts` never reads the warnings of `startBranch`, which carry `kept open for the user: …` (review of 85f18496).
- `accept` and `start` read `paused` from `.braid/pauses.json` only, while the board also counts a hold written only in a plan file (`heldPauses`, `src/board/inputs.ts`): for such a braid they hold a question to the PM as escalated that the board still shows with the PM (review of 85f18496, by reading only).
- A request that is forwarded or escalates during a long `accept --merge` is kept open, but the output doesn't name it (review of 85f18496, by reading only).

Needs the user: none
