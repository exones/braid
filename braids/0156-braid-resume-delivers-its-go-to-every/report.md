# 0156 report

## Cause

`braid resume` sends each go text with `t3 thread send <id> -` (src/board/deliver.ts, called from `sendGo` in src/board/holding.ts). The send to the 0026/A worker failed because that thread was **archived**: T3 refuses it ("Thread <id> is archived and cannot receive messages.", exit 1), and no retry helps. Nothing else in the path was at fault; each other suspect was ruled out:

- The id form: the `thread:delegated-task:…%3A…` id passes through `runT3` and `cmd.exe` intact (fake `t3.cmd` in a temp profile echoed its arguments exactly).
- A finished (completed) delegated child: a real throwaway child I created, `t3 thread send <id> -` answered `Sent.`, exit 0.
- A busy thread / `queued`: T3 queues it as the next turn (its help says so); the notice gate's `queued` is only used by board notices, not by the resume command, and `deliver` already treats it as delivered.
- An archived child: same id, after archiving it, exit 1 with the text above, on both tries.

So the go to an archived worker was lost: `sendGo` listed it under `not told:` in the command output and nothing else. (The worker "resumed anyway" because its work went on from the PM/coordinator.) A transient T3 error (a child run's "provider event stream closed") fails once; `deliver`'s second try already covers that.

## What changed

- `sendGo` (the one path of `braid resume`, `--programme`, `--all-holds` and the board's Go and Go all): a worker or child thread that still can't be reached after the two tries makes the braid's coordinator get a go text naming it; the failure is also an FYI request (`reportUnreached`; braid and thread ids only).
- The resume commands exit 1 only when no thread got the go; `not told:` lines say who was told instead and the FYI handle.
- Docs: `docs/cli.md`, `docs/board.md`, the help text, and decision D0156.1.

## Verified

- Cause: fake `t3.cmd` echo test (ids intact), real throwaway child: completed child `Sent.` exit 0; archived child "is archived and cannot receive messages." exit 1.
- New tests in test/board-hold-all.test.ts (fake t3: success, queued, failure then success, failure twice with fallback, nobody reachable, coordinator unreachable): both fail on the old code (`git stash` of src: 2 failed) and pass on the new (2 passed); the whole file passes (31 tests; 30 before the second test's assertion fix, then both 0156 tests re-run green).
- Gate: `npm run verify -- -Tests` on board-hold-all, board-hold-go, holds, pauses, cli, board-answer, board-stop: 100 tests, 100 pass (also docs-gate, typecheck, build). The picker chose every test because `src/cli.ts` (a help-text line) changed; per BRAID.md I ran this explicit set, not the full suite, which CI runs.

## Assumed or not checked

- assumed: the 0026 case was an archived worker thread; I proved that an archived thread fails this way, not what state 0026/A's thread was in on 2026-12-12.
- not checked: the hold/limit-resume sends in the steerer (`send` in steerer.ts, `resume.ts`) already use `deliver` (one seam) and report failures through the board's own retry and warnings; I changed only the go path.
- not checked: the FYI is addressed to the user, not specially to a PM that ran the resume.

## Impact

- components: `braid resume`, Go and Go all (`sendGo`), the board's requests list (a new FYI kind of entry).
- docs: `docs/cli.md`, `docs/board.md`, help text, `docs/decisions.md`.
- upgrade: none; a go that fully succeeds behaves as before.

For later items: the board's Go dialog could show the "told instead" coordinator; a PM that ran the resume could be the FYI's addressee.

Needs the user: none
