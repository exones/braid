---
id: '0176'
title: "Codex's new default model and shared allowance"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P78. Codex's default model is now GPT-6.3 Astra, and ChatGPT and Codex now share one usage allowance on Chat and Work plans (scout idea 2026-12-17-gq91, items 7 and 9). After this story a user sees correct Codex limits in `braid limits` and on the board's limits panel, and the report tells them whether the pinned Codex model is still the right one, with a proposal they decide on.

Expected size: about 60 lines of code in 3 to 4 files, plus tests and docs.

## Start here

- `BRAID.md` `models`: Codex is pinned only as `steering.fallback: codex / gpt-6-luna / effort=low`; `braid limits` marks `steering.*` as unused (0074/C: the board pauses by code), so today nothing launches on Codex through BRAID.md.
- `src/braids/limits.ts` (`readUsage`, `parseWindows`, `SCOPED_WINDOWS`): reads `<T3CODE_HOME>/caches/<instanceId>.json` `usageLimits.windows`. Every kind other than `weekly` is read as `session` (`w.kind === "weekly" ? "weekly" : "session"`), so a `monthly` window gets the session threshold and the session meter.
- `src/board/limits.ts` (`buildView`, `emptiest`) and `src/board/limits-view.ts` (the chip's `S`/`W` parts and hover text): the board shows the emptiest `session` and `weekly` window.
- `src/commands/limits.ts`: `braid limits` output; `src/board/steerer.ts` pauses on the same readings.
- `test/limits.test.ts`, `test/board-limits.test.ts`: the reader's and the board's tests.
- The scout idea: `braid inbox show 2026-12-17-gq91`; its sources are T3's releases and the Codex changelog.

## Change

- `src/braids/limits.ts`: read the Codex allowance right, whatever the check below finds: keep a window's own kind (at least `session`, `weekly`, `monthly`) instead of folding every non-weekly kind into `session`, and give a kind other than session and weekly a threshold (the weekly one unless the worker finds a reason otherwise, logged as `Decided:`); a scoped pool entry in `SCOPED_WINDOWS` only if the Codex reading shows a window that counts for some models only.
- `src/board/limits.ts`, `src/board/limits-view.ts`: the chip and panel show such a window under its own kind (not as `S`), and the panel lists it with its label.
- Tests for each of the above, on fixture caches in the Codex shape (`primary` session, `secondary` weekly, plus any shape the check finds).
- Shared: `readProvider`/`WindowReading` in `src/braids/limits.ts`, used by `braid limits`, `braid launch`'s pause check, the board's chips and panel, the steerer's pauses and the trace's limit snapshots (`src/trace/snapshots.ts`).

## Already decided

- Changing a model in `BRAID.md` stays the user's: the worker does not edit `BRAID.md`; it proposes in `report.md` (keep `gpt-6-luna`, move to `gpt-6.3-astra`, or drop the unused `steering` entry), with evidence, under `Needs the user`.
- T3's cache file is braid's only source for limits (read-only, no call to OpenAI or T3). If the shared allowance can't be read right from it (for example Codex reports a bucket T3 drops), the worker stops and proposes (a T3 issue, another source), and builds nothing for it unasked.
- `gpt-6-luna` is still offered by Codex 0.177.4 as T3 lists it (`~/.t3/caches/codex.json` `models`, 2026-12-17); the retirement the idea names is of GPT-5.6 models (secondary source, to be checked).
- Cursor's monthly windows get the same kind fix as a side effect; that is intended (they are mislabelled `S` today), not scope growth.
- The other items of idea 2026-12-17-gq91 (T3 notifications, delegates' slowdown, queued turns, compaction) are not part of this story; the idea stays open for them.

## Out of scope

- Editing `BRAID.md`, the skills, `AGENTS.md` or `CLAUDE.md`.
- New limit sources (Codex app-server, OpenAI APIs), and the board's pacing (0135).
- Changing thresholds in `BRAID.md` `limits`.

## Completion

- [ ] The Codex reading is checked against Codex's own report: the windows Codex reports for this account (its `/status` screen or its app-server's rate-limit read, read-only), T3's `codex.json` cache and `braid limits codex --json` at the same minute; the report says whether the shared ChatGPT/Codex allowance shows as its own window or inside `primary`/`secondary`, and whether T3 drops anything
  Proof: a readiness table in report.md (window id, kind, used percent and reset per source, with the time read); the three agree within 1 point, or the mismatch is named and handled by the boxes below or a proposal. A known bad case: a cache older than `limits.stale` must read `unknown`, not a number.
- [ ] Every window kind T3 writes is read as its own kind: a `monthly` window is no longer shown or held as a session window in `braid limits`, `--json` and the board's chip and panel
  Proof: new tests in `test/limits.test.ts` and `test/board-limits.test.ts` on a fixture with `monthly` windows fail before the change and pass after; the existing Codex-shaped and Claude-shaped fixtures still pass unchanged.
- [ ] The board's limits panel shows Codex right on the live caches
  Proof: `braid board` on this machine (or `/api/board` `limits`) next to `braid limits codex`: the same windows, percents left and resets; a screenshot of the panel in `run/`.
- [ ] report.md proposes the Codex pin: whether `gpt-6-luna` is still offered and supported (T3's model list, the Codex changelog), what GPT-6.3 Astra changes for braid, and a recommendation (keep, move to `gpt-6.3-astra`, or drop the unused `steering` entry) under `Needs the user`; `BRAID.md` unchanged
  Proof: the evidence cited in report.md with its source and date; `git diff origin/main -- BRAID.md` empty.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (docs/cli.md "Provider limits", docs/board.md "Provider limits"), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
