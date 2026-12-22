# 0156 report

## Cause

`braid resume` sends each go text with `t3 thread send <id> -` (src/board/deliver.ts, called from `sendGo` in src/board/holding.ts). The send to the 0026/A worker failed because that thread was **archived**: T3 refuses it ("Thread <id> is archived and cannot receive messages.", exit 1), and no retry helps. Nothing else in the path was at fault; each other suspect was ruled out:

- The id form: the `thread:delegated-task:…%3A…` id passes through `runT3` and `cmd.exe` intact (fake `t3.cmd` in a temp profile echoed its arguments exactly).
- A finished (completed) delegated child: a real throwaway child I created, `t3 thread send <id> -` answered `Sent.`, exit 0.
- A busy thread / `queued`: T3 queues it as the next turn (its help says so); the notice gate's `queued` is only used by board notices, not by the resume command, and `deliver` already treats it as delivered.
- An archived child: same id, after archiving it, exit 1 with the text above, on both tries.

So the go to an archived worker was lost: `sendGo` listed it under `not told:` in the command output and nothing else. (The worker "resumed anyway" because its work went on from the PM/coordinator.) A transient T3 error (a child run's "provider event stream closed") fails once; `deliver`'s second try already covers that.

## What changed

- `sendGo` (the one path of `braid resume`, `--programme`, `--all-holds` and the board's Go and Go all). The two tries are not new (`deliver` already tried twice); new is what happens after them: a worker or child thread that still can't be reached after the two tries makes the braid's coordinator get a go text naming it; the failure is also an FYI request (`reportUnreached`): braid id, thread ids and fixed words only. T3's own reason (it may hold a path or host name) stays in the command output; a test with a path in the reason checks it doesn't reach the public request.
- The resume commands exit 1 only when no thread got the go; `not told:` lines say who was told instead and the FYI handle.
- Docs: `docs/cli.md`, `docs/board.md`, the help text, and decision D0156.1.

## Verified

- Cause: fake `t3.cmd` echo test (ids intact), real throwaway child: completed child `Sent.` exit 0; archived child "is archived and cannot receive messages." exit 1.
- New tests in test/board-hold-all.test.ts (fake t3: success, queued, failure then success, failure twice with fallback, nobody reachable, coordinator unreachable): the "flaky" half of the first test (fail once, then success) passes on the old code too, since `deliver` already retried; the archived/fallback, exit-1 and FYI parts fail on it (`git stash` of src: both tests failed) and pass on the new code; the FYI test asserts the request exists, so a silent `openRequest` failure fails it; the whole file passes (31 tests; 30 before the second test's assertion fix, then both 0156 tests re-run green).
- Gate: `npm run verify -- -Tests` on board-hold-all, board-hold-go, holds, pauses, cli, board-answer, board-stop: 101 tests, 101 pass (also docs-gate, typecheck, build). The picker chose every test because `src/cli.ts` (a help-text line) changed; per BRAID.md I ran this explicit set, not the full suite, which CI runs.

## Assumed or not checked

- checked after merging origin/main (0152's read caches): resume's delivery path reads T3 with `readT3(root, { run })` and sends through `deliver` on the plain runner; only `status` and the `clean` dry run wrap the runner in `cachedT3`, and `src/commands/pauses.ts`, `holding.ts` and `deliver.ts` don't use it, so resume reads the archived/live state fresh. No change needed.

- assumed: the 0026 case was an archived worker thread; I proved that an archived thread fails this way, not what state 0026/A's thread was in on 2026-12-12.
- not checked: the hold/limit-resume sends in the steerer (`send` in steerer.ts, `resume.ts`) already use `deliver` (one seam) and report failures through the board's own retry and warnings; I changed only the go path.
- not checked: the FYI is addressed to the user, not specially to a PM that ran the resume.

## Impact

- components: `braid resume`, Go and Go all (`sendGo`), the board's requests list (a new FYI kind of entry).
- docs: `docs/cli.md`, `docs/board.md`, help text, `docs/decisions.md`.
- upgrade: none; a go that fully succeeds behaves as before.

For later items: the board's Go dialog could show the "told instead" coordinator; a PM that ran the resume could be the FYI's addressee.

Needs the user: none
