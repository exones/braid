# 0190/M report: main merged in; the wake and accept keep both changes

## What changed

`origin/main` (4f0ca4e11) is merged into the branch with merge commit 1d08f25f5. Three files conflicted; `git show --remerge-diff 1d08f25f5` shows the resolution.

| File, function | Kept from the braid branch | Kept from `main` | How both hold |
| --- | --- | --- | --- |
| `src/board/wake.ts`: `changedWakeMessage`, `messageFor`, `followerMessage`, `tell` | 0190/L: `stayFor`, the `stay` note at the end of a message | 0194/B: `knownBefore`, the changed and late texts, `followerNow`, the `busy` wait, `went`, the notice `check` | The note goes through `messageFor` to every kind of answer wake. The send and the check's `due` build the message with one function, so a note that changed while the send waited stops the old text. `tell` passes its braids on when it calls itself again. Its parameter `read` is now `known`, since `main` has a local `read` there. |
| `src/commands/done.ts`: `acceptItem`, strand merge | 0190/E: `mergePr` | 0194/B: `answersHeard` | `answersHeard`, then `mergePr`. The story and final PR merge merged without a conflict: `answersHeard` stays before the acceptance is recorded, so a refusal changes nothing. |
| `docs/cli.md`: the `braid accept` row | 0190/E: what a refusal and a failed step say | 0194/B: the wait for a changed or late answer | Both sets of sentences. |

Two faults only the combination has, fixed here:

- `stayFor` took any follower of a request that was not forwarded for the braid's coordinator. Since 0194/B the PM follows a change of its own answer, so it would have read the coordinator's stay-put note. A follower gets the note only on the PM's own request.
- A held-back answer changed after the release, but before the board sent it, has no hold mark of its own, so the message replacing it would have lacked the note. `keptBack` (new, `src/braids/requests.ts`) also counts the replaced answer the thread never got.

## Why

The braid branch has to hold today's `main` before 0190/E, F, G and L go into it, and a coordinator told to stay put has to be told so in every kind of answer wake.

## Validation

- `npm run typecheck` passes. No tests ran on this machine.
- CI: see Verified.
- New `test/board-wake-stay.test.ts`: a changed answer (with the PM following), a late answer, and an answer replaced after the release.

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
