# 0088/R: clean keeps a folder when T3's answers disagree

The four cases in which the live check of #750 saw `braid clean --yes` remove a folder an agent may work in each have a test, by id and over the whole project. For a folder T3's database names, no case needed a code change. One needed it: a thread that T3 lists as live but calls unknown by its id is no longer taken as gone, by `braid clean` or `braid drop`.

## What changed

1. **T3's list and T3's read disagree.** When a list row says a thread is live (queued, preparing, starting, running, waiting, or with work pending) and T3's own read says it has no such thread, the thread counts as one T3 gave no answer for (`readFresh` in `src/board/t3.ts`, `readSignedIn` in `src/t3/read.ts`; `T3.disputed`).
   - `braid drop` refuses without `--force`: `T3 could not read thread <id>`.
   - `braid clean` takes T3 as not read. Such a recorded child keeps its record and checkout, and the item's worktree and branch stay too, even when the database shows it stopped.
   - Over the sign-in, a recorded thread that is queued or starting is now read by its id; before, only its row was used.
   - A thread neither the list nor the read knows is gone, as before.
2. **The random red of 0093/D:** the forbidden word is now one no request name can hold.
3. **A test's fake T3** (`test/clean-abandoned.test.ts`) listed a running thread and then said it had none. It now shows the thread; no assertion changed.

## The four cases

All in `test/clean-other-users.test.ts`. Each makes the dry run and the `--yes` run, then its control: the same scene without the thread.

| Case | Test | Code change needed |
| --- | --- | --- |
| 1. T3 answers neither way | `R1: …` | no: the database keeps the folder, and when it can't be read either, everything stays |
| 2. The sign-in is refused, the command line works | `R2: …` | no: the database keeps it, and a refusal is never read as "no such thread" |
| 3. Listed as running, "not found" by id | `R3: T3 lists a thread …` | no for the worktree, by the database; yes for a recorded child's checkout, where clean took T3's word as whole |
| 3. The same for the item's own recorded child | `R3: a recorded child …` | yes: its record went, and with it the worktree and branch |
| 4. A running subagent no record names | `R4: …` | no: the database keeps it, listed or not |

In cases 1 and 2 a recorded child's checkout has no control that goes: T3 gives no answer for the child itself, so it always stays.

`braid drop`: `drop refuses over a thread that T3's list names as running or queued …` in `test/t3-cli-signed-read.test.ts`, by both ways, with its control.

## Validation

Local tests are stopped on this computer: **no test, build or gate ran here**, only `npm run typecheck`. CI runs the tests; the results are filled in once it has.

## Docs

- Updated: `docs/cli.md` (`braid drop`, what clean never removes, an unreadable T3), `docs/braids-format.md` (`braid drop`), `docs/decisions.md` (D0097.2).
- Unchanged, searched for `braid drop`, "no answer" and "no such thread": `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the help text in `src/cli.ts`.

## Open

- One disputed thread anywhere in the project makes clean take T3 as not read, as one unanswered thread already does: more stays until a later run.

For later items:

- `braid accept` still goes on over an untitled thread that is listed as running and then "not found". `next`, `start` and `launch` now name it in their note.
- While the sign-in is refused, clean asks single threads over it and gets no answer, so it keeps every recorded child's checkout though the command line could tell. Safe, but it could ask the command line then.

Needs the user: none

## Impact

- components: `braid clean` and the board's hourly clean keep more when T3 contradicts itself; `braid drop` refuses then; `braid next`, `start` and `launch` add a note. Readers of `T3.unanswered`, by search in `src`: `src/commands/moves.ts`, `src/commands/clean.ts` and `t3Note`. `LIVE_STATUSES` moved to `src/board/t3.ts`; `src/board/t3-mcp.ts` still exports it for its readers.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md`, as above.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0.

## Assumed or not checked

- not run here: every test, the worker gate, and `braid clean` on any real project.
- inferred until CI has run: that the tests are green on this code, and which of them are red on the old code.
