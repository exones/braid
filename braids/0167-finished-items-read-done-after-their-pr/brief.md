---
id: '0167'
title: "Finished items read Done after their PR leaves the 500-PR window"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Finished, accepted items read In Progress again once their PR is older than the 500 newest PRs (leftover 2026-12-15-gpei, reported by another project's PM, which has more than 2,000 PRs; diagnosed and reproduced read-only on 2026-12-15).

- braid reads every PR with one `gh pr list --state all --limit 500` (`src/board/github.ts:159`) and matches an item's PR by head branch (`github.ts:299-308`). Older PRs are not in that list.
- `statusOf` (`src/braids/lifecycle.ts:161-180`) makes an item Done only from a merged PR in that list or a stored Done; without either it falls back to the brief's stored status, often In Progress. An `accepted` event counts only while the PR is still open.
- `goalMerged` (`lifecycle.ts:187-202`) counts a braid's merged final PR only when every strand reads finished, so one strand whose PR fell out keeps its braid In Progress too.
- The board then nudges "looks idle" on finished work. This repository has hit the same cap (0152/E's report).
- `braid accept` uses the same list (`src/commands/done.ts:475-477`) and refuses such an item with "it has no PR".

## Change

- For an item with an `accepted` lifecycle event whose PR is not in the window, take the PR number from the event's `review` link (`…/pull/<n>`) and read that one PR (`gh pr view <n> --json …`), then treat it as found. Merged results go into a lasting local cache (a merge is final; the `KeptMap` pattern in `src/board/done.ts:29`), so each such PR is read once, not on every refresh.
- Files: `src/board/github.ts` (the lookup for the missing items), `src/board/inputs.ts` (pass in the records' PR numbers), maybe a helper in `src/braids/lifecycle.ts` for the PR number from an event; `braid accept`'s PR lookup gets the same fallback.
- Out of scope: paging through all PRs (0152/E measured about 8 s against 2.4 s per read); items accepted before `accepted` events existed (they keep relying on a stored Done; say so in the docs).

## Already decided

- An item counts as merged only from GitHub's answer for that PR, never from the `accepted` event alone.
- A PR read that fails (offline, rate limit) changes nothing and is retried at the next refresh; nothing reads Done on a guess.
- braid 0162 (States and lanes) changes `statusOf` and `goalMerged` on its braid branch (new stored statuses and Dropped). Keep this change in the PR lookup, not in `statusOf`'s rules, so the two merge cleanly; 0162 merges main before its final PR.
- Tier S fast lane: one PR into main, the user merges. If it turns out much bigger, say "not small after all".

## Completion

- [x] An accepted strand whose merged PR is outside the 500 window reads Done, and its braid reads Done once its final PR merged
  Proof: a test with a stubbed `gh` whose list lacks the strand's PR and whose `pr view` returns it merged; `braid status` output in a throwaway repository.
- [x] A merged PR read this way is cached and not read again on the next refresh; a failed read changes nothing and is retried
  Proof: tests counting the `gh pr view` calls.
- [x] `braid accept` finds the PR the same way instead of refusing with "it has no PR"
  Proof: a test.
- [x] Docs from BRAID.md `docs` that this makes untrue are updated (board.md on how Done is read; decisions.md), or report.md says none
  Proof: report.md lists each doc checked.
- [x] The worker gate from BRAID.md passes
  Proof: its summary line in report.md.
- [x] report.md written with `## Verified` and `## Assumed or not checked`
  Proof: report.md in the PR.

## Plan

- `withAcceptedPrs` (src/board/accepted-prs.ts): for each accepted item the PR list lacks, `gh pr view <n>` of the PR in its event's review link; merged results kept in `.braid/accepted-prs.json`.
- Wired into `readInputs` (board, status, accept) and `braid list/view`.
