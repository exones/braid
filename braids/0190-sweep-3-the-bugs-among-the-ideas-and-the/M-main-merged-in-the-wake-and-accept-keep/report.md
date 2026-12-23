# 0190/M report: main merged in; the wake and accept keep both changes

## What changed

`main` is merged in twice, each with a merge commit: 4f0ca4e11 (1d08f25f5) and, after it moved, 95e2ee129 (2fbdec6de; the brief's amendment). `git show --remerge-diff <merge>` shows each resolution.

### First merge (4f0ca4e11)

| File, function | Kept from the braid branch | Kept from `main` | How both hold |
| --- | --- | --- | --- |
| `src/board/wake.ts`: `changedWakeMessage`, `messageFor`, `followerMessage`, `tell` | 0190/L: `stayFor`, the `stay` note at the end of a message | 0194/B: `knownBefore`, the changed and late texts, `followerNow`, the `busy` wait, `went`, the notice `check` | The note goes through `messageFor` to every kind of answer wake. The send and the check's `due` build the message with one function, so a note that changed while the send waited stops the old text. `tell` passes its braids on when it calls itself again. Its parameter `read` is now `known`, since `main` has a local `read` there. |
| `src/commands/done.ts`: `acceptItem`, strand merge | 0190/E: `mergePr` | 0194/B: `answersHeard` | `answersHeard`, then `mergePr`. The story and final PR merge merged without a conflict: `answersHeard` stays before the acceptance is recorded, so a refusal changes nothing. |
| `docs/cli.md`: the `braid accept` row | 0190/E: what a refusal and a failed step say | 0194/B: the wait for a changed or late answer | Both sets of sentences. |

### Second merge (95e2ee129: 0097's #723 and #732, 0191/A's #724)

| File, function | Kept from the branch | Kept from `main` | How both hold |
| --- | --- | --- | --- |
| `src/commands/pauses.ts`: `releaseClaimed` | 0190/L: the line written while still held (`placed`, passed to `sendGo`) | 0097: `snapshot`, the T3 read over the sign-in | `const t3 = await snapshot(…)`, then `sendGo(…, only ? [] : placed)`. |
| `src/braids/check.ts`: `checkBraids` | the dependency, circle and unticked-box warnings (`linkWarnings`, which replaced `relatedWarnings`) | 0191/A: `reservedElsewhere` | Both lists are in the returned warnings. |
| `docs/cli.md`: the `braid check` and `braid accept` rows | their added and changed sentences | their added and changed sentences | A sentence-level three-way merge with no conflict. |

`src/board/wake.ts` merged without a conflict: #732 changed how `sent` and `check` are passed (`{ sent, check }`). Read after the merge: the send and the `due` check still build the message with the same function, the note included. The other release commands keep `claimOwed`, `lineFirst` and `sendOwed` beside `snapshot`.

### Found while merging

Two faults only the combination of the first merge has, fixed here:

- `stayFor` took any follower of a request that was not forwarded for the braid's coordinator. Since 0194/B the PM follows a change of its own answer, so it would have read the coordinator's stay-put note. A follower gets the note only on the PM's own request.
- A held-back answer changed after the release, but before the board sent it, has no hold mark of its own, so the message replacing it would have lacked the note. `keptBack` (new, `src/braids/requests.ts`) also counts the replaced answer the thread never got.

## Why

The braid branch has to hold today's `main` before 0190/E, F, G and L go into it, and a coordinator told to stay put has to be told so in every kind of answer wake.

## Validation

- `npm run typecheck` passes after each merge. No tests ran on this machine.
- CI: see Verified.
- New `test/board-wake-stay.test.ts`: a changed answer (with the PM following), a late answer, and an answer replaced after the release.
- No test of either side is deleted or edited by the two merges; `test/board-wake-changed.test.ts` and `test/requests-change.test.ts` (0194/B) are as on `main`, so a changed answer to a coordinator that may go on reads as there.

## Docs

- Updated: `docs/cli.md` (both changes in the `accept` row), `docs/board.md` (which wakes end with the note).
- Unchanged by this strand beyond what the merge brings from `main`: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI's help, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- A changed or late answer says "act on it" and then the note, as 0190/L's plain answer says "then act". The note limits the action, so neither wording changed.
- As in 0190/L, only a wake a hold or pause kept back carries the note.
- #715 (0097) also changes `src/board/wake.ts` and `docs/cli.md`: whichever merges second takes `main` in again.

For later items: none

Needs the user: none

## Impact

- components: the board's answer wakes (`tell` and the message functions of `src/board/wake.ts`) and `braid accept --merge`. Searched `rg -n "stayPut|changedWakeMessage|messageFor|stayFor|heldBack|answerWakeMessage|followerMessage" src test`: the message functions are used in `wake.ts` and three test files; `heldBack` still decides the "held back" words in `answerAge`.
- data: none written differently; `keptBack` only reads the marks.
- docs: the two files above.

## Verified

- Both `main` commits are in: `git merge-base --is-ancestor` succeeds for 4f0ca4e11 and 95e2ee129.
- Full suite on the final code (2fbdec6de): [run 51444991123](https://github.com/exones/braid/actions/runs/51444991123), `verify:full`, Windows 2283 tests, 2282 passed, 0 failed, 1 skipped; Ubuntu 2283 tests, 2279 passed, 0 failed, 4 skipped; Pester 0 failed on both.
- `npm run typecheck`: exit 0 on 2fbdec6de's code.
- The combined case is red without the note: probe PR #734 (the changed and late message without it, on the first merge's code), [run 51438836387](https://github.com/exones/braid/actions/runs/51438836387), Ubuntu: 2146 tests, 2 failed, the changed and the late test. The same code with the note was green ([run 51438819937](https://github.com/exones/braid/actions/runs/51438819937), Windows and Ubuntu). The probe is closed and its branch deleted. It was not run again after the second merge, which left the combined case as it was.
- No test deleted: `git diff --diff-filter=D f3aec8e4 HEAD -- test` and the same against 95e2ee129 are empty; `git show --remerge-diff` of the two merge commits changes no test but the new one.

## Assumed or not checked

- not checked: against a real T3 or a real board (the tests use a fake T3 in temporary folders).
