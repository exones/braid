The test file `test/board-action-threads.test.ts` no longer waits for 900 s when GitHub answers a Hold too late. No product code changed.

- The click loop counts `noted` as finished: the click is out and only stays until somebody reads its note.
- The loop fails after 60 s, naming the action, the click's state and its error.
- The file uses a `gh` of its own, so the machine's `gh` plays no part: it answers "no GitHub" at once (a copy of `node` named `gh.exe` with a preload on Windows, as `test/beside-reads.test.ts` does; a shell script elsewhere). It replaces the old `GH_CONFIG_DIR` and token lines.
- A new case holds the programme while the stand-in answers HTTP 502, and checks that the click is `noted` with "GitHub didn't answer".

Docs: none affected.

Open: nothing. CI measured the test on both systems (below).

Decisions: the stand-in is in (about 15 lines), since it was a small change. The file grew by about 35 lines, not the 20 expected.
For later items: none
Needs the user: none

## Impact

no impact outside its own code

## Verified

- Without the `noted` condition, the new case hangs and the loop's limit ends it: `braid gate -- npm run test -- test/board-action-threads.test.ts` (Windows, Node 26.13.0): 19 tests, 18 passed, 1 failed, "the hold click is still noted after 60 s: null".
- With it, the case passes, and so do the three Hold cases: the same command with `--test-name-pattern=Hold`: 4 tests, 4 passed; "Hold of a programme" 7.4 s, the new case 8.4 s.
- The other 15 cases passed with the stand-in and the limit: the first run above (they don't reach the `noted` condition).
- The new case passes with the stand-in answering HTTP 502: its click is `noted` with "GitHub didn't answer". The note alone doesn't show which `gh` ran, since one slower than 5 s gives the same note.
- CI at 355e7b10 (run 52994751636): `verify (windows-latest)` and `verify (ubuntu-latest)` both green.
- Windows (job 164085954164): "Hold of a programme finishes while …" 4.3 s, "a Hold that ends with a note …" 3.4 s.
- Ubuntu (job 164085954607): the same two cases 2.2 s and 0.7 s.
- Type check: `braid gate` (`npm run typecheck`) exit 0.
- No docs change: the PR holds only this test file and `braids/0225-…`.

## Assumed or not checked

- inferred: the hang in CI came from a first `gh` call over 5 s on GitHub's Windows machine; not measured there.
