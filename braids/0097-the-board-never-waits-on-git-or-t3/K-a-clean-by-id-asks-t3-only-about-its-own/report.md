# Report 0097/K: A clean by id asks T3 only about its own threads

## What changed

- `braid clean <number|id>` asks T3 only about the braid's own recorded threads and the running ones. No other braid's record is read, with or without a thread list; the one-by-one walk through old records, and the second thread list that spared some of them, are gone. Whether another thread has a folder comes from 0088/K's read of T3's database, which was already asked before every removal.
- While the `t3` command line's thread list doesn't finish (no usable sign-in), `status` and `accept` ask `thread show` by id for their own recorded threads. They start only once the list has been pending for 5 s (or a tenth of the read's limit), after the list took its place under 0097/P's limit; a thread asked there is not asked again by the same read.
- `accept` refuses as soon as one of those threads runs, naming it. Otherwise it refuses as before.
- `status` shows each answered thread under its item, shows `running` or `review running` for one that runs and `?` elsewhere, and says the list is unread.
- The signed-in read of `status` and `accept`, 0097/P's limit, 0097/O's lists and 0097/G's partial read and total limit are unchanged.

## Why

A clean by id asked about hundreds of other braids' old records one by one (over 7 minutes), and `status` and `accept` waited for a list that never came (the brief's Goal).

## The Completion boxes against the code before this strand

- No record of another braid: did not hold (`readItem`'s `others`).
- Another braid's thread keeps its folder: the rule held (`folderHeld`, `src/t3/thread-folders.ts`); tests for another braid's thread on a clean by id were missing.
- Own folders still go: held; a test with old records of other braids was missing.
- `status` and `accept` without a list: did not hold.

## Behaviour that differs

- A clean by id no longer keeps a folder because `thread show` says that a thread recorded only for another braid runs there. T3's database decides: a thread it has keeps its folder, running or idle; one it doesn't have at all keeps nothing (0088/K's rule, not loosened).
- Older tests in `test/clean-item.test.ts` expected the old walk. Those about another braid's running thread (no folder, a recorded folder, another T3 project) now give the thread to the database and expect its answer; the two that counted the walk's calls now expect none. The test of the thread list's limit calls the list directly, because clean no longer asks it. `test/support/agent-states.ts` no longer hands clean a second list.

## Validation

No test ran on this computer (the limits of this run). The type check and the build passed. The proof of the tests is CI on this PR's head.

Docs: `docs/cli.md` (`status`, `accept`, what a clean by id asks T3) and `docs/decisions.md` (D0097.5, which replaces the parts of D0159.3 and D0159.4 about other braids' records). The other docs of `BRAID.md` are not affected.

## For later items

- `signedInThreads` (`src/t3/live.ts`) and the `ListThreads` type have no caller left in the product, only three tests. Removing them means deleting those tests, so it was not done here.

Needs the user: none

## Impact

- components: the `braid` CLI: `clean <number|id>` (which threads T3 is asked about), `status` and `accept` (only while a command line thread list doesn't finish).
- docs: `docs/cli.md`, decision D0097.5.

## Verified

- The worker gate passes: `npm run typecheck` (`tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0, no errors. It has no test counts.
- The build passes: `npm run build`, exit 0.
- The item records are well formed: `braid check`, `braids OK: 190 braids, 439 strands`.
- The tests behind the first four boxes, in `test/clean-item.test.ts` and `test/t3-list-hangs.test.ts`: CI `verify (ubuntu-latest)` and `verify (windows-latest)` on this PR's head, which holds these ticks. Their test counts are in that run.

## Assumed or not checked

- inferred: the clean-by-id test with old records fails on the code before this strand, because `readItem` asked about every such record when it had no thread list (its command line cases; the signed-in cases passed before too).
- inferred: the two tests with a hanging list fail on the code before, because nothing asked `thread show` while the list was pending: `status` had no thread lines and `accept` refused as unread without naming the thread.
- inferred: the test for another braid's thread in a merged item's worktree fails without the database check, because no other check then keeps that worktree once the thread's run is not asked about.
- inferred: an `accept` of an already merged PR that stops early for a running recorded thread treats T3 as unread, as it does today whenever the list fails; so a request to a PM thread that is gone is then not counted as shown to the user. Only the command line path, only while the list is slow.
- assumed: a clean by id, `status` and `accept` end in seconds in a large project. Nothing was timed.
