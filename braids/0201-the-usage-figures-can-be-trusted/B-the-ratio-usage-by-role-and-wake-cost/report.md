# 0201/B report: the ratio, usage by role and wake cost say what they mean

## What changed and why

Three figures on the Metrics page and in `braid stats` did not mean what they said, and one thing was missing without a word (faults 3, 7 and 8 of the braid).

- **One coordination ratio** (`coordinationOf`): PM + coordinators over workers, reviewers, researchers, checkers and sprinters. The metric, the tile and the comparison read it. The metric's columns are now coordination, work and unknown role; unknown is on neither side, and the tile names its size. The help says native helpers count with their thread's role.
- **Usage by role** on the Overview, under the tiles: units and percent per role, with the range before when compared. It is `computeStats(..., "role")`, so it is `braid stats --by role`.
- **Reacting to messages** (`src/trace/claims.ts`): each call counts once, under the newest message to its thread sent before it whose run covers it. A thread's T3 row and transcript row are joined by the sessions on the rows and have one programme. A receiver is also joined with the sessions T3 lists for it (its row may name none, or not the one that ran): a collect records them for every stored message's receiver, old ones too, in the `meta` key `receiver_sessions`. It is computed when read, so messages already stored need no change. A message whose stored cost counted calls but whose receiver has no call in its span now reads as unknown (the existing "wake cost known for N of M messages" note), not zero. The stored `woken_*` columns are left as they are.
- **Agents on another computer:** a collect turns each child T3 marks as remote into one `remote-child` event with its parent's project and programme and its title's braid and strand. The page and `braid stats` say `Not included: N runs of agents on another computer`, or nothing. Nothing about that computer is stored; the event's key is a hash of T3's local id of the child. No schema change.

![after, desktop, light](pictures/after-desktop-light.png)

Before and after, desktop and phone, light and dark, on made-up data: the files in `pictures/`.

## Decisions

- T3's sessions of a receiver go into a `meta` row, not onto `threads.sessions`: that column also decides ties and which row a transcript's calls move to (`src/trace/tie.ts`, `src/trace/collect.ts`, `src/trace/collect-t3.ts`, `src/trace/messages.ts`), so filling it could move other figures. No schema change.
- The reacting share's numerator holds the calls claimed by a message **sent in the range**, matching its "messages in" column and the study's figure. A call that reacts to a message from before the range is in the usage, not in the wake cost.
- `communication` prices each claimed call with the call's own model (before: the receiver thread's model), so a thread's wake cost can't pass its usage.
- A provider filter does not narrow the count of remote runs: nothing of their provider is kept.

## The trial on a copy of the real database

Made with one `VACUUM INTO` over a read-only connection, run with a scratch home, then deleted. The real trace database and T3's database were only read. Study's period: 2026-12-18 to 2026-12-25 13:30 UTC.

| | old way | this build |
|---|---|---|
| Calls counted under messages to PMs | 16,401 | 5,235 of the PMs' 11,193 (5,039 by messages labelled to a PM alone in the first trial, the study's figure; the rest are messages to other rows of the same threads) |
| Reacting share, PM / coordinators / both | over 100% for PMs | 51.6% / 41.9% / 45.3% |
| Threads whose wake cost exceeds their calls (all time) | | 0 of 2,712 |
| Runs of agents on another computer, no filter | not said | 334 |

The plan read "about 342" remote runs. T3 itself holds 334 for this period (same count, queried directly), so the event count is complete for what is there now.

`communication` took 1.1 s and `reacting` 1.2 s on the copy.

On a second fresh copy, the reviewed build (93999521) and this one each collected and read the same data:

| Study's seven days | 93999521 | this build |
|---|---|---|
| Messages with a stored cost that get no call | 375 | 233 |
| Calls claimed, reviewers | 12,338 | 13,222 |
| Calls claimed, coordinators | 6,810 | 7,152 |
| Calls claimed, researchers | 679 | 729 |
| Calls claimed, PMs | 5,235 | 5,235 |

The gains are the calls the review found missed (884, 342, 50). All 233 messages still without a call have a call of their receiver in their span, claimed by a newer message (each call counts once); none is without one, so none reads as unknown. Every table of the two collected copies holds the same rows, except `meta`: `last_collect` and the new `receiver_sessions` (about 660 KB, 3,865 receivers, rewritten at each collect). Both copies are deleted.

## Docs checked

- Updated: `README.md`, `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0201.2, D0201.3, D0132.7 marked replaced), the CLI's help text (`src/cli.ts`). The ratio's change is dated 2026-12-26.
- Unchanged, nothing untrue in them: `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`, `docs/roadmap.md`.

For later items:

- A remote child whose parent thread lost its programme counts under no programme: 64 of the 334 on the copy, which was read without braid's project list, so it is an upper bound.
- The collector still writes the `woken_*` columns it no longer reads for the figures (`braid stats sql` can read them). 0201/F, which changes the same pass, could stop costing them.

Needs the user: none

## Impact

- components: the `braid` CLI and the board. `braid stats --metric coordination` has new columns (`coordination`, `work`, `unknown`, in place of `pm`, `coordinator`, `worker`; also in `--json`), as the brief says. `braid stats --json` has a new field `remote`, and `/api/metrics` has `remote` and `byRole`. `braid trace status` has a line for T3's list of remote agents. Searched `src` and `web/src` for every reader: `METRICS` (`src/commands/stats-metrics.ts`, `src/board/metrics-page.ts`, both through the same results), the old `wakes` (`communication` and `reactingShare` only), `woken_*` (`src/trace/messages.ts` writes them; no other reader left), `idOf`/`idsOf` of `src/trace/tie.ts` (renamed and exported; used in `tie.ts` and `claims.ts`), `computeStats` (`src/commands/stats.ts`, `src/board/metrics.ts`).
- data: the trace database gets `remote-child` events and the `meta` keys `remote_status` and `receiver_sessions` (read only by `src/trace/claims.ts`; an entry stays while a stored message names the receiver). `threads.sessions` is not written by this, so ties, repair, By braid and thread trace are unchanged (the table comparison above). No schema change; an installed older braid reads them as events of a kind it doesn't show, except `braid trace status`, which lists the kind.
- upgrade: stored messages give the new figures; those of receivers whose rows lack sessions need one collect first. Remote children of the retention period appear at the first collect.
- docs: the list above.
- client communication: the ratio on the page is lower than before for the same usage (the definition changed); no skill changes.

## Verified

- The ratio is the same in the metric, the tile and the comparison, with every role: `test/trace-figures.test.ts`, first test.
- The page's usage by role equals `braid stats --by role`, with the range before: same file; pictures in `pictures/`.
- Each call once, several messages in one run, an earlier run still working, a thread with two rows: same file.
- Remote children: with, without and a changed layout (skipped with a reason, the collect goes on): same file. On the copy: log 2026-12-26, `Measured:`.
- The first six tests of that file fail on the base commit facdf5f5, and the seventh (a receiver row with no sessions, and one without the session that ran, both already stored) on the reviewed commit 93999521 (`actual: [3,0,0,0]`, `expected: [3,2,300,150]`), each built from `git archive` in a scratch folder. All 7 pass here.
- The measure and the table comparison above: log 2026-12-26, `Measured:`.
- `test/trace-metrics.test.ts` (updated for the new counting): 9 of 9 pass.
- The worker gate: `braid gate` (`npm run typecheck`) ends with exit code 0 and no error.
- Links in the changed docs: `node scripts/check-markdown-links.mjs . <the five files>` reports none broken.

## Assumed or not checked

- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- not checked: the other test files that read the Metrics page or `braid trace status`; CI runs them.
- not checked: `braid stats` and the page from two checkouts (a Completion box of the braid, not of this strand).
- inferred: a claimed share for runs over hours (the longest to a PM was 520 minutes) counts the calls of the whole run as reacting, as the old definition did; no other reading of "a run covers it" was tried.
