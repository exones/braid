# 0184 report: The board tidies T3 threads by itself

## What changed

- `src/board/tidy.ts` (new): the tidy step. `tidyPlan` is the pure decision per T3 row: settle every thread of a Done or Dropped braid; snooze (no end date) the coordinator of a Planned, Queued or Held braid; leave everything else. A thread is a braid's by its title (`<emoji> <repo> <n>[/<X>] <role>: …`, this repository's names), a `.braid/reviews.json` record of `<n>` or a strand of it, or a `🧭 <repo> pm check:` title naming `<n>` (a checker naming several braids is settled once all are Done). Never touched: pinned, waiting for input or a pending request, a braid with a request open to the user, a PM thread, a thread with work under way (live status, a pending background task, blocked on a thread wait), a thread no braid owns. A titled thread or checker counts only in the T3 project at the repository's main checkout (`projectIdAt`, new in `src/board/t3-mcp.ts` and now used by the hub's own lookup too), so two projects with the same repository name don't tidy each other's threads. `tidyState` reads the card's lane (Held for a usage limit doesn't count; a programme hold or Hold all counts as Held).
- The memory `.braid/t3-tidy.json` (thread → action, braid state, time): one action per thread per braid state; an entry is dropped when its braid is seen in another state (so Queued → Working → Queued snoozes again) or after 90 days; missing or broken reads as empty.
- `tidier`, a board `Waker` added after the size valve in `src/commands/board.ts`: per project at most once per `FULL_EVERY_MS` unless a braid's state changed; one `t3_thread_list {allProjects, includeSubagents, settled: false}` (new `listUnsettled` in `src/board/t3-mcp.ts`) shared by the projects of one refresh within 60 s; one `t3_thread_organize` per action, recorded after it succeeds; `<project>: tidied: settled n, snoozed m` on stderr; a refused call or an unreadable list is warned once and tried again at the next full read; signed out, no call and one line.
- Docs: `docs/board.md` new section "Tidy threads" and the MCP messages line; `docs/decisions.md` D0184.1.

## Why

The user finds T3's panel crowded. The board already holds the signed-in MCP session and the cards' lanes, so it tidies with one list per full read and one call per thread it acts on. The planning probe showed a message wakes a snoozed thread and un-settles a settled one, so there is no un-snooze step, and the once-per-state memory keeps a thread the user brought back from being settled again.

## Validation

- `test/board-tidy.test.ts`, 30 tests (three added in the review round: background task, thread wait, another project of the same name, each failing without its check): one per decision case on rows shaped as T3's list, `tidyState` per lane, and the step with a fake MCP client (once per state, a state change acts again, no list between full reads, broken memory, signed out, refused call, pruning). A mutation check removed each rule from the build in turn: each removal fails at least one test (log, Measured).
- Live run on three scratch threads (`run/after.md`): the built step's decision on real T3 rows, settle and snooze applied, a second run on undone rows made no call, a message woke the snoozed coordinator, scratch threads archived.
- Worker gate: see Verified. Tests picked: the suggestion lists 68 files by imports (`src/board/t3-mcp.ts` and `src/commands/board.ts` are hubs); run were `board-tidy` (new), `board-t3-mcp` (the shared list helper), `board-valve` and `board-wake` (the waker chain), `board-acting`, `board-steer`, `board-hold-go`, `board-projects`, `board-failure` (boards that run the steerer and its steps, and read docs), `t3-signin` (the sign-in the step reads). Dropped: the rest import `t3-mcp.ts` through `src/t3/live.ts` or `board.ts` only for unrelated code; my change to `t3-mcp.ts` adds two exports and moves the hub's project lookup into one of them. CI runs the full suite.

## Docs

- `docs/board.md`: updated ("Tidy threads", and the "Messages" line of "The read over MCP").
- `docs/decisions.md`: D0184.1 added.
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, CLI help: unchanged (no command or flag changes). `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged (not affected).

## Open

- The live run fed the step its braids as cards and made the step's calls through the worker's own T3 session, not the board's sign-in (which reads the real `~/.braid` secret store, out of bounds for this run). Logged as `Decided:`.
- 0183 (A calmer Questions panel) touches none of this branch's files (checked against `origin/braid/0183-a-calmer-questions-panel`); `main` hasn't moved since the branch was cut.

For later items: 0088's brief, when 0088 resumes: drop 0088/C (replaced by this), and narrow 0088/E to settled subagents whose parent is deleted (as the 0184 brief says; the PM applies it).
Needs the user: none

## Impact

- components: the board's acting steps gain the tidy step; it uses the board's MCP session (`src/board/t3-mcp.ts`, two added exports `listUnsettled` and `projectIdAt`; the hub's project lookup now calls `projectIdAt`, same behaviour), one list per full read and one `t3_thread_organize` per thread acted on. Searched `rg "listLive|listEvery|t3-mcp.js"`: the existing readers are unchanged.
- data: a new local file `.braid/t3-tidy.json` in the main checkout, written only by the board; T3 thread state (settled, snoozed) of braid's own threads changes, reversible by a message or by hand.
- upgrade: the first full read after the upgrade settles the unsettled threads of every Done or Dropped braid it can tie by title or record, older braids included (assumed small: the PM settled 26 braids' threads by hand on 2026-12-21).
- docs: `docs/board.md` (Tidy threads), `docs/decisions.md` (D0184.1).

## Verified

- The decision and the step: `node --test test/board-tidy.test.ts`: tests 30, pass 30, fail 0.
- Each rule's test fails without the rule: log, Measured (mutation check), 2026-12-21.
- On the real T3, settle and snooze as decided, once per state, a message wakes the snoozed coordinator, no other thread moved in the counts: `run/after.md`, `run/before.json`, `run/calls-1.json`, `run/calls-2-same-state.json`; log, Measured (live run), 2026-12-21.
- Signed out: test "signed out, the step makes no T3 call and says once that it can't tidy".
- Worker gate: `npm run verify -- -Tests <the 10 files above>`: exit 0 in 155 s; docs-gate passed, typecheck and build passed; tests 202, pass 202, fail 0. After the review round (live check widened, project guard): `npm run verify -- -Tests` on board-tidy, board-t3-mcp, board-projects, board-failure, t3-signin: exit 0 in 33 s, docs-gate passed, tests 84, pass 84, fail 0.

## Assumed or not checked

- assumed: the first run's batch after the upgrade is small (not counted).
- inferred: the board's own sign-in client makes the same `t3_thread_organize` calls as the worker's session did; the live run didn't go through the board's sign-in.
- inferred: "no other thread changed" rests on the all-project counts (unsettled 74 → 72, snoozed 13 → 14), not a per-thread diff; other agents could in principle have moved counts in both directions at once.
