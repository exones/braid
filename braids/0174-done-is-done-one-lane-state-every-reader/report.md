# 0174: Done is Done: one lane state every reader uses

## What changed

- **Done on the record** (0174/A, PR #619): a merge of a story's, strand's or final PR is recorded as a `done` event in `lifecycle/<item>.json` on `braid-requests`. `statusOf` reads it first; a later drop, backlog or planned move wins. Writers: `braid accept`, `braid clean --yes`, the board's record-done step after each read (merges of the last 14 days, at most 5 a refresh), and `braid edit --status Done` (needs a counted merge, refused while a drop or backlog is the last move). Items merged before have no `done` and still read Done from their merged PR. `braid edit --status` away from the item's own branch only records; `braid check` and `check --plan` read the record and stored statuses only, offline. D105 narrowed by D0174.1.
- **Gone branches and stale braids** (0174/B, PR #622): a local branch gone on origin (or never pushed) no longer overrides `main` or the record and loses to a live copy; a derived 24-hour `stale` mark on `braid status`, `braid list --open` and the board card; a reopened item no longer reads Done from its old PR, and a relaunch records `started` again; the board nudges no Done braid (test). Docs for the whole braid: D0174.2, D0174.3, README, cli, board, braids-format, CLI help.
- **Merge main into 0174** (0174/D, PR #623, added at Finish): `main` with 0170, 0173 and 0175 merged in; seven conflicts resolved keeping both sides (0170's `MERGEABLE_READS` retry and 0174's done logic checked by the review); `check --plan` refuses queued braids by the record status.

## Completion

All six boxes hold:

1. Done at once in all four readers: 0174/B's try-out, `B-gone-branches-and-stale-braids/run/try-out-after.txt`: `braid status`, `braid list`, `braid check --plan` and the board card all read Done, with GitHub answering and with GitHub unreadable. The same script before this braid (`try-out-before.txt`): with GitHub unreadable `braid status` and `list` read Working, the board card In Progress, and `check --plan` notes the row is not Done.
2. Gone branch with a stale local worktree reads Done: same run (origin branch deleted, local worktree kept; card "read from main" after, "read from braid/0002-story" before), and 0174/B's `stale-gone.test.ts`.
3. No status command edits a foreign working tree: 0174/A's `done-record.test.ts` (edit in a main checkout leaves `git status` clean, including a merged story with its branch deleted and an unstarted strand of a braid on its branch).
4. Stale mark and no nudge for Done: 0174/B's `stale-gone.test.ts` (fixed clock, one test per clearing condition) and `board-nudge.test.ts`.
5. Older items: 0174/A's `accepted-prs.test.ts` and `done-record.test.ts` (a record with no `done` and a merged PR reads Done).
6. Docs: 0174/B's report.md, "Docs", lists each doc in `docs` as updated or unchanged; 0174/D kept both sides' text.

## Decisions

- Where Done is recorded: the user's answer A (little-tomato-rknw): a `done` event on `braid-requests`, never a commit on a code branch; older items read Done from their merged PR.
- Docs strand C folded into 0174/B; A and B kept separate (the PM's slicing note).
- 0174/A's size (887 vs 400 lines) from three review rounds; two review suggestions moved into 0174/B; 0174/D added at Finish for the conflicting main merge (logged).
- Bulk backfill limited to merges of the last 14 days, the board at most 5 commits a refresh.
- A never-pushed local branch counts as gone once `main` or the record has the item (the brief's rule; `braid start` pushes every item branch).

## Impact

- components: the `braid` CLI (`statusOf` and every reader of `loadLiveBraids`; accept, clean, edit, check, check --plan, start/launch), the board (record-done step, stale mark, card), the record branch `braid-requests` (new `done` event). Handled in 0174/A and 0174/B.
- data: `lifecycle/<item>.json` gains `done` events, and `started` again on a relaunch after a move; no format change otherwise. An older CLI that rewrites an item's file drops the `done` it can't parse; readers then fall back to the merged PR (noted, not fixed).
- upgrade: older CLIs skip `done` and read the merged PR as before; old items read as before; the 14-day/5-a-refresh limits keep an upgraded board from writing one commit per item ever merged.
- docs: handled as a whole in 0174/B (table in its report.md) and kept in 0174/D.
- client communication: a `stale` word on `braid status` and `braid list --open` lines; README updated. No skill change in this braid. One skill wording proposal, for the user: the workflow reference's line on moves made away from the brief's branch could name `braid edit --status`.

## Verified

- CI green on each strand PR at its merged head (#619 3c87881d, #622 f62cb5ea, #623 a9ecfe77), both OSes; independent reviews not blocking at those heads (links in each strand's accepted log entry).
- The try-out output above, from 0174/B's `run/try-out.mjs`.
- `braid check`: OK; warns on 0084/F (stored Done, merged PR #388, no `done` on the record), a real gap the new check found (leftover 2026-12-17-to3q).

## Assumed or not checked

- The board's record-done step and the stale line on the card were tested through functions and the try-out's model read, not in a live `braid board` against GitHub or in a browser.
- r2v7 (planned rows reading Working without starting) was not found in this code; inferred cause an older skill. Leftover 2026-12-17-ukmc.

## Open

Leftovers: 2026-12-17-m09x, lg8e, to3q, diza, uubs (0174/A), mipi, ukmc (0174/B), xuyz (0174/D).
