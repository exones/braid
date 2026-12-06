---
id: '0132/K'
title: "Messages from closed requests and no events for refused commands"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 47
---

## Goal

The PM's live check of the second early PR #502 (0132/D and 0132/J into main, at 29d30ffa) failed on one point and found two smaller ones; #502 is held until they are fixed (request windy-magnet-kkgs, answered B). Fix them on the braid branch so a new #502 can be handed over.

1. **Blocking:** answers, forwards and withdrawals are never collected as messages. `safeRequests` (`src/trace/messages.ts`) calls `loadRequests` (`src/braids/requests.ts`), which returns open requests only. Live: 42 requests closed since 2026-12-04 gave 3 request-channel rows (all still open) and 0 answer rows. 0132/D's test passed only because it passes requests in directly.
2. Answer, withdraw and forward events carry no braid (the request's name isn't a braid id); take the braid from the request record.
3. A refused or no-op command still writes an event: a failed `ask`, `hold`, `forward` or `edit 9999` with exit 1, and `resume 0140` on an unpaused braid ("nothing changed", exit 0).
4. `other` is 74% of messages live (the brief expected about half): split it into a finer kind where the message's shape allows, so 0132/E's communication metrics mean something.

Expected size: about 150 lines in 5 files.

## Start here

- `src/trace/messages.ts`: `safeRequests` and the classifier (`MessageKind`, the function that returns `"other"`).
- `src/braids/requests.ts`: `loadRecord` (every request, open and closed) next to `loadRequests` (open only).
- `src/trace/events.ts`: the `answer`, `withdraw` and `forward` kinds and how an event's braid is set; `src/cli.ts` `traceCommandEvent`, where every command's event is written.
- `test/trace-messages.test.ts`, `test/trace-events.test.ts`.

## Change

- Messages read every request in the window, closed ones included (`loadRecord`), so answers, forwards and withdrawals become rows; a test goes through the real loader on a fixture requests branch with closed requests (answered, forwarded, withdrawn) and fails on today's code.
- `answer`, `withdraw` and `forward` events take their braid (and strand) from the request record the handle names.
- **Decided (coordinator):** a command that is refused (non-zero exit) or changes nothing writes no event, since `events` records state changes; no schema change and no outcome field. A test: a refused `ask` and a no-op `resume` write no row, a real `ask` writes one.
- Split `other` into finer kinds from the message's shape where it is clear (for example a status update, a relay of the user's words, a merge or install notice); keep `other` for the rest, still storing no text. State live the share left in `other` before and after.
- Collecting twice still adds no rows; existing rows are rewritten at the next collect without a migration.

## Already decided

- No schema change: the trace schema stays version 1 (migration 2 belongs to 0135); new kinds are values of the existing column.
- Privacy as in the braid: numbers, ids, titles, roles and labels only.
- Placement: a fix strand on the braid branch, ordered before 0132/E, decided by the coordinator (findings on a braid-branch PR into main belong to no worker). 0132/E's PR merges into the braid branch only after the new #502 has merged into main.
- Not here: `--window` over 7 days totalling 100.5% and the spread on short stretches go to 0132/G; the board's demo mode reading the trace database is a leftover.

## Out of scope

- The board's valve, pause, fresh-session and resume events (checked live at Finish, after the install).
- Any metric (0132/E).

## Plan

1. `safeRequests` reads `loadRecord` (all requests); a `withdrawn` event becomes a row.
2. `traceCommandEvent` writes nothing for a non-zero exit (except `gate`, `ci-wait`) or output saying "nothing changed"; `answer`, `withdraw`, `forward` take braid and strand from the request their name resolves to (`requestItemOf`).
3. `classify` splits `other` into the existing kinds by shape (no schema change: the column has a CHECK).
4. Tests, docs/cli.md, live proof on a copy of the trace database.

## Completion

- [x] Closed requests' answers, forwards and withdrawals are collected as messages
  Proof: a test through the real request loader with closed requests fails before the change and passes after; on a copy of the user's trace database and requests branch, the branch build's `braid trace collect` gives answer rows in the dozens since 2026-12-04 (before: 0), output in Verified.
- [x] Answer, withdraw and forward events carry their braid; a refused or no-op command writes no event
  Proof: tests for each, with a refused `ask` and a no-op `resume` as known bad cases; a live run of the branch build on a temporary trace setting shows the same.
- [x] Fewer messages land in `other`
  Proof: the share of `other` before and after on the same copied data, in Verified.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
