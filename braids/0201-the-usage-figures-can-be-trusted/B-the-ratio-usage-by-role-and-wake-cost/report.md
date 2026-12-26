# 0201/B report: the ratio, usage by role and wake cost say what they mean

## What changed and why

Three figures on the Metrics page and in `braid stats` did not mean what they said, and one thing was missing without a word (faults 3, 7 and 8 of the braid).

- **One coordination ratio** (`coordinationOf`): PM + coordinators over workers, reviewers, researchers, checkers and sprinters. The metric, the tile and the comparison read it. The metric's columns are now coordination, work and unknown role; unknown is on neither side, and the tile names its size. The help says native helpers count with their thread's role.
- **Usage by role** on the Overview, under the tiles: units and percent per role, with the range before when compared. It is `computeStats(..., "role")`, so it is `braid stats --by role`.
- **Reacting to messages** (`src/trace/claims.ts`): each call counts once, under the newest message to its thread sent before it whose run covers it. A thread's T3 row and transcript row are joined by their sessions and have one programme. It is computed when read, so messages already stored need no change. The stored `woken_*` columns are left as they are.
- **Agents on another computer:** a collect turns each child T3 marks as remote into one `remote-child` event with its parent's project and programme and its title's braid and strand. The page and `braid stats` say `Not included: N runs of agents on another computer`, or nothing. Nothing about that computer is stored; the event's key is a hash of T3's local id of the child. No schema change.

![after, desktop, light](pictures/after-desktop-light.png)

Before and after, desktop and phone, light and dark, on made-up data: the files in `pictures/`.

## Decisions

- The reacting share's numerator holds the calls claimed by a message **sent in the range**, matching its "messages in" column and the study's figure. A call that reacts to a message from before the range is in the usage, not in the wake cost.
- `communication` prices each claimed call with the call's own model (before: the receiver thread's model), so a thread's wake cost can't pass its usage.
- A provider filter does not narrow the count of remote runs: nothing of their provider is kept.

## The trial on a copy of the real database

Made with one `VACUUM INTO` over a read-only connection, run with a scratch home, then deleted. The real trace database and T3's database were only read. Study's period: 2026-12-18 to 2026-12-25 13:30 UTC.

| | old way | this build |
|---|---|---|
| Calls counted under messages to PMs | 16,397 | 5,231 of the PMs' 11,193 (5,039 by messages labelled to a PM alone, the study's figure; the other 192 are 15 messages to other rows of the same threads) |
| Reacting share, PM / coordinators | over 100% for PMs | 51.6% / 39.7% |
| Threads whose wake cost exceeds their calls (all time) | | 0 of 2,710 |
| Runs of agents on another computer, no filter | not said | 334 |

The plan read "about 342" remote runs. T3 itself holds 334 for this period (same count, queried directly), so the event count is complete for what is there now.

`communication` took 0.55 s and `reacting` 0.55 s on the copy.

## Docs checked

- Updated: `README.md`, `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0201.2, D0201.3, D0132.7 marked replaced), the CLI's help text (`src/cli.ts`). The ratio's change is dated 2026-12-26.
- Unchanged, nothing untrue in them: `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`, `docs/roadmap.md`.

For later items:

- A remote child whose parent thread lost its programme counts under no programme: 64 of the 334 on the copy, which was read without braid's project list, so it is an upper bound.
- The collector still writes the `woken_*` columns it no longer reads for the figures (`braid stats sql` can read them). 0201/F, which changes the same pass, could stop costing them.

Needs the user: none

## Impact

- components: the `braid` CLI and the board. `braid stats --metric coordination` has new columns (`coordination`, `work`, `unknown`, in place of `pm`, `coordinator`, `worker`; also in `--json`), as the brief says. `braid stats --json` has a new field `remote`, and `/api/metrics` has `remote` and `byRole`. `braid trace status` has a line for T3's list of remote agents. Searched `src` and `web/src` for every reader: `METRICS` (`src/commands/stats-metrics.ts`, `src/board/metrics-page.ts`, both through the same results), the old `wakes` (`communication` and `reactingShare` only), `woken_*` (`src/trace/messages.ts` writes them; no other reader left), `idOf`/`idsOf` of `src/trace/tie.ts` (renamed and exported; used in `tie.ts` and `claims.ts`), `computeStats` (`src/commands/stats.ts`, `src/board/metrics.ts`).
- data: the trace database gets `remote-child` events and a `meta` key `remote_status`. No schema change; an installed older braid reads them as events of a kind it doesn't show, except `braid trace status`, which lists the kind.
- upgrade: stored messages give the new figures as they are. Remote children of the retention period appear at the first collect.
- docs: the list above.
- client communication: the ratio on the page is lower than before for the same usage (the definition changed); no skill changes.

## Verified

- The ratio is the same in the metric, the tile and the comparison, with every role: `test/trace-figures.test.ts`, first test.
- The page's usage by role equals `braid stats --by role`, with the range before: same file; pictures in `pictures/`.
- Each call once, several messages in one run, an earlier run still working, a thread with two rows: same file.
- Remote children: with, without and a changed layout (skipped with a reason, the collect goes on): same file. On the copy: log 2026-12-26, `Measured:`.
- All six tests of that file fail on the base commit facdf5f5 (built from `git archive` in a scratch folder), and pass here (6 of 6).
- `test/trace-metrics.test.ts` (updated for the new counting): 9 of 9 pass.
- The worker gate: `braid gate` (`npm run typecheck`) ends with exit code 0 and no error.
- Links in the changed docs: `node scripts/check-markdown-links.mjs . <the five files>` reports none broken.

## Assumed or not checked

- assumed: the full suite passes on Windows and Ubuntu; CI runs it.
- not checked: the other test files that read the Metrics page or `braid trace status`; CI runs them.
- not checked: `braid stats` and the page from two checkouts (a Completion box of the braid, not of this strand).
- inferred: a claimed share for runs over hours (the longest to a PM was 520 minutes) counts the calls of the whole run as reacting, as the old definition did; no other reading of "a run covers it" was tried.
