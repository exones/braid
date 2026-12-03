---
id: '0084/K'
title: "Say FYI, not Look"
status: To Do
labels: ["kind:task", "tier:S", "ui"]
dependencies: ['0084/J']
order: 55
---

## Goal

Everything the user sees calls a `look` request "FYI" instead of "Look", decided by the user (jolly-dolphin-g57o, A, through the PM). Runs after 0084/J is merged, before the final PR.

Expected size: about 80 lines in 8 files, tests included.

## Start here

- `web/src/App.tsx`, `web/src/Close.tsx`: the board's mark and tooltip for a `look` request, the Questions panel's folded group, the Acknowledge card, the phone's Requests view.
- `src/braids/requests.ts` (`KINDS`, `actOf`), `src/commands/requests.ts` (`braid ask --kind`), `src/cli.ts` (help).
- `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`.

## Change

- Every user-facing word "Look" for a `look` request becomes "FYI": the mark and its tooltip, the Questions panel's folded group, the Acknowledge card, the phone's Requests view, and the act word where it is shown to the user.
- `braid ask --kind fyi` is accepted and stored as the existing kind; `--kind look` keeps working as an older spelling. The stored kind does not change, so old records and agents don't break.
- `docs/board.md`, `docs/cli.md`, `docs/braids-format.md` and the CLI help say FYI (mentioning `look` as the older spelling where the kind is named).
- Tests: `--kind fyi` and `--kind look` store the same kind; the board shows "FYI".

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided": it is binding.
- The user (jolly-dolphin-g57o, A): say FYI, not Look; no change to the stored kind; no skill text changes.

## Out of scope

- Skill text; renaming the stored kind.

## Plan

1. `question-list.ts`: `kindWord` (`look` reads `FYI`), used wherever a kind is shown; the folded group is "FYI".
2. `actOf("look")` returns `FYI`, so the panel, cards, `braid requests` and pushes follow. The stored kind stays `look`.
3. `braid ask --kind fyi` maps to `look`; `--kind look` stays. Help and refusals say FYI.
4. Board mark tooltip, panel row mark, Requests tab badge, `braid status` lane note.
5. Docs, D128, tests, screenshots on `braid board --demo`.

## Completion

- [x] The board, the Questions panel, the Acknowledge card and the phone's Requests view say "FYI" for a `look` request (tests or screens)
- [x] `braid ask --kind fyi` and `--kind look` open the same kind (test)
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open
