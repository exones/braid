---
id: '0084/D'
title: "Docs: Several open questions per item"
status: To Do
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0084/A', '0084/B', '0084/C', '0084/E', '0084/G', '0084/I']
order: 40
---

## Goal

Read everything 0084 changed, from 0084/A on, and bring the docs from BRAID.md `docs` up to date as a whole, together with the braid skills' lines that state the old rule ("a new question replaces your open question on the item").

Expected size: about 120 lines in 9 files.

## Start here

- The braid's log and every strand's report in `braids/0084-several-open-questions-per-item/`.
- `docs/braids-format.md` "Requests" ("An item has at most one open question per asker ..."), `docs/cli.md` rows `braid ask`, `braid answer`, `braid withdraw`, `braid handover`, `docs/board.md` (the PM's own requests, the card, the Questions panel, notifications), `docs/decisions.md` D96 and D118, `docs/roadmap.md`, `README.md`, `docs/getting-started.md`, the CLI help in `src/cli.ts`.
- `.agents/skills/braid/SKILL.md` "Talking to the user" ("A new question replaces your open question on the item, a wait your wait on that braid") and "Sweep" step 2 ("a new question replaces it"). Search `.agents/skills/` for any other line that relies on the old rule (`rg -n -i "replace" .agents/skills`).

## Change

- The docs listed above, where they state the old rule or the board's one-question view.
- `docs/decisions.md`: a new decision for several open questions per item, naming what it changes in D96 (a question no longer replaces a question) and why (the user, 2026-11-27).
- `.agents/skills/braid/SKILL.md` and any other skill line found: a new question no longer replaces one; to replace your own, withdraw it (`braid withdraw <handle> --why`) and ask again; with several open, answer and withdraw by handle. Change only the words that are wrong and add no sections ("don't overblow skills").
- `.agents/skills/braid/SKILL.md` "Talking to the user": one line that a request the user dismissed (Dismiss, `braid answer --dismiss`, 0084/C) is asked again only when it is still needed, saying what changed (the user, 2026-11-28).
- `.agents/skills/braid/SKILL.md`: one line that `braid accept` refuses while a request is with the user or the PM (0084/G; the user, yellow-lantern-xejq): wait for the answer or ask the PM.
- `.agents/skills/braid-pm/SKILL.md`: one line that the PM is woken with the user's answer to a request it forwarded (0084/G).
- `.agents/skills/braid/SKILL.md` (and `braid-pm` where it hands over): every `braid handover` it shows takes `--context-file -` with the recap's context, as `braid ask` does (0084/G added `braid handover --context|--context-file`; a handover without context reached the user as a bare title, fuzzy-monkey-vqnk).
- `.agents/skills/braid/SKILL.md` "Talking to the user" and `.agents/skills/braid-pm/SKILL.md`: one line that a request's text and context are pushed to the public record branch, so they hold no local paths, user names, host or Tailscale names or addresses (those go in the chat message only) (the user, 2026-11-28, sleepy-mango-ltec).
- Docs for Acknowledge and Dismiss (0084/C): `docs/board.md`, `docs/cli.md` (`braid answer --ack|--dismiss`), `docs/braids-format.md`.
- Notes from the strands since this brief was written: the braid's decisions are now D124 to D127 (renumbered by 0084/I; the braid log maps the old numbers); read `docs/board.md` as a whole, since main's braid 0080 (T3 over MCP) and this braid's wakes (still through the `t3` CLI) now meet there; `docs/braids-format.md` and D127 call a coordinator's handover something "the user never saw", which isn't true for a handover sent straight to the user: fix the wording (0084/G review at 2ce72a65); `docs/braids-format.md` still says `braid forward <id>` (0084/A review).
- `report.md`: each doc and skill file checked, as updated or unchanged.

## Already decided

- Read the braid brief `braids/0084-several-open-questions-per-item/brief.md` "Already decided": it is binding.
- The skill edits are part of the user's goal ("A coordinator that wants to replace its own question withdraws it explicitly"). Per AGENTS.md the user merges skill changes: this PR is handed over through the PM, not merged under the preset.

## Out of scope

- Any product code.
- Skill changes beyond the old rule and the dismissed-request line.

## Completion

- [x] Every doc from BRAID.md `docs` and every skill line that states the old rule is updated; report.md lists each file checked, as updated or unchanged
- [x] `docs/decisions.md` has the new decision
- [x] The Pester suites (`pwsh -NoProfile -File scripts/Test-Pester.ps1`) and the gate command from BRAID.md pass
- [x] report.md written: what changed, why, validation, anything open

## Plan

1. Skills: `.agents/skills/braid/SKILL.md` (Sweep step 2, the handover command in "Accept and hand over" step 5 with `--context-file -`, the accept refusal, "Talking to the user": no replacing, withdraw to replace, dismissed requests, nothing local in request text) and `.agents/skills/braid-pm/SKILL.md` (`braid forward <handle>`, the wake with the user's answer, nothing local in request text).
2. Docs: `docs/braids-format.md` (`braid forward`, the "never saw" wording), `docs/cli.md` (`braid accept`), `docs/board.md` (read as a whole; one line that the board's messages still go through `t3 thread send` when signed in), `docs/getting-started.md` (several open questions), `docs/roadmap.md` (braid 0084).
3. `docs/decisions.md`: D121 (from 0084/A) is the decision; notes on D45 and D96, D127's wording, and a decision-log line.
4. report.md with every file checked; Pester and the gate.
