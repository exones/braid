# 0086/K report: T3 approvals and questions become requests

## What changed

- **What T3 gives** (log `Found:` 2026-12-06): signed out, `t3 thread show --json` gives only `pendingRequestCount`; signed in, `t3_pending_request` lists a thread's pending questions by id (never approvals) and reads each. The PM chose to build on that (gentle-violin-4jae, A).
- **The snapshot** (`src/board/t3.ts`, `src/board/t3-mcp.ts`): a new `waiting` map, by thread, of every running agent (worker, recorded reviewer, researcher or worker child) and running coordinator with `pendingRequestCount` above 0. Each entry has its item, role, count, link, and, signed in, the pending questions (`t3_pending_request` list and read; null signed out).
- **The step** (`src/board/t3-requests.ts`, run first among the acting board's wake steps): per waiting thread of an open braid (not Done; held too), one `kind: action` request per pending prompt:
  - approvals: "A worker waits for your approval in T3", `doneWhen: t3:<thread>`;
  - signed in, each question with its own text: `t3:<thread>/<id>`;
  - signed out: "A worker waits for you in T3 (an approval or a question)".
  - Context: "**Who:** PM of <slug> · braid <n> <title> · worker of <strand>", "Stopped since <time>" (first seen), and what to do. The request's `thread` is the waiting thread.
  - Opened through `openUniqueAsync`, which opens nothing when an open request already has the same `doneWhen` (checked inside the record write).
  - Closed `met` by `board` ("T3 no longer shows it") when T3 no longer shows the prompt.
  - The PM thread of a PM-run braid gets one FYI line, remembered as a `reminded` event "sent to the PM", not while the braid is held or paused.
- **The wake** (`src/board/wake.ts`): T3 requests are skipped by the answer wakes, so nothing is ever sent to the waiting thread.
- **Display:**
  - Questions panel rank `t3`, group "Waits for your approval in T3", right after Escalated, with only "Open the thread in T3 ↗" (no Answer or Dismiss).
  - The card's need shows the text plainly with that link, replacing the generic "An agent asked a question".
  - The programme card: "The PM needs you: a worker of 0089 waits for your approval in T3 (35m)" (`pmNeedsYou`).
  - The phone programmes strip's "N needs you" now reads `needsYouCount`, the same function as the Needs You lane header.
- **A failed read of one thread** (review of PR #512): the snapshot's `unread` names the threads whose read failed (`thread show` or `t3_thread_read`, or, signed in, their pending requests). Their requests are neither met nor reopened, so no new push or PM line comes of a blip (log `Fixed:`).
- **Pushes:** unchanged code. A T3 request is a request to the user, so `pushesOf` gives one push per request whose Thread button opens the waiting thread (tested).
- **Demo:** two T3 requests in `demoShown`: 0009/B's worker, and 0006's coordinator under inbox-sweep for the programme line.

## Why

A worker sat about 5 hours on a T3 permission prompt while the only sign was a Needs You card the user doesn't watch (brief Goal). Now it is a request where the user looks, and the PM knows.

## Validation

- New `test/board-t3-requests.test.ts` (11 tests):
  - the mock T3 signed in and the CLI signed out;
  - the fields, the Done-braid skip and the wording;
  - `t3Ending`;
  - one request across two refreshes and a restart, then met, then reopened on a new prompt;
  - T3 unread;
  - the PM woken once, not while held, and nobody woken on close;
  - a thread whose read failed (signed out and in): `unread`, nothing asked for it, its requests kept with the same codes (so the same pushes), no second FYI, met at the next good read without the prompt;
  - the older reader;
  - the demo board's group, need, programme line and push;
  - `pmNeedsYou`;
  - the banner count.
- `test/fixtures/t3-mcp-mock.ts` answers `t3_pending_request` (list and read).
- Updated tests:
  - `board-t3-mcp.test.ts`: the signed-in snapshot equals the signed-out one apart from `waiting.questions`; one `t3_pending_request` list call for the waiting thread.
  - `board-hold-go.test.ts`: the new `thread send` caller is named.
- Screenshots of `braid board --demo` (port 7871, temp HOME): `run/demo-board-t3-requests.png` (Questions panel group, cards) and `run/demo-programme-pm-needs-you.png` (the programme card line).

## Docs

- `docs/board.md`: updated.
  - New section "Waits for your approval in T3".
  - Needs You rule 3 (the generic question until it is a request).
  - The Questions panel order (new group 2).
  - The phone strip's count.
  - "Nothing else pushes".
- `docs/braids-format.md`: updated with the `t3:` done-when forms.
- `docs/decisions.md`: updated with D0086.9.
- Unchanged:
  - `README.md` and `docs/getting-started.md`: no user-facing setup change.
  - `docs/cli.md` and the CLI help: `braid ask` doesn't take `t3:`.
  - `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Anything open

- **A thread T3 stops knowing, signed out.** `thread show` fails the same way for a thread T3 doesn't know as for a failed read, so such a thread's request is kept (as a failed read's is) until the user dismisses it. Signed in, T3 says "not found" for one read, and the next read closes it once the thread is no longer listed.
- **Unrecorded children.** A delegated child that nobody recorded with `braid launch` or `braid review` isn't read, as before (the board can't place it).
- **A dismissed T3 request.** It is closed, and reopens at the next refresh while T3 still shows the prompt. The panel offers no Dismiss for it; `braid answer --dismiss` still can.
- **The gate ran every test, twice.** Both gate runs after the merge went over every test instead of the chosen set: a quoting error in my shell line passed an empty `-Tests`. It was green; see Verified.

For later items: when T3 lists approvals (sent T3 a missing-capability report), add the command to the context and split approvals from questions signed out.

Needs the user: none

## Impact

- **`src/braids/requests.ts`** (shared reader and record): additive only.
  - New: `openUniqueAsync`, `T3_DONE`, `t3DoneOf`, `t3Done`, `isT3Request`, and the `doneWhen` doc comment. `parseRecord`, `conditionEnding`, `filterLive`, `holding` and `openRequest` are unchanged.
  - Every braid command reading requests sees T3 requests as ordinary open `action` requests with a `t3:` done-when. `braid requests` lists them, and `braid answer` can close one (the board reopens it while T3 still shows the prompt).
  - **An older braid** reads the record as before. `parseRecord` keeps any `doneWhen` string and `conditionEnding` falls through to null for `t3:`, so it shows the requests and never closes them, drops no other request and doesn't fail (test "an older reader").
- **`web/src/App.tsx`**:
  - The Needs You lane header and the phone programmes strip both read `needsYouCount`. The strip's "N needs you" now counts Needs You braids instead of programmes; the desktop Programmes panel's section count is unchanged.
  - `AskingLink` takes `t3` for the "Open the thread in T3 ↗" label.
- **`src/notify/message.ts`**: not changed. A T3 request pushes like any request to the user, with only a Thread button.
- **`src/board/t3.ts`, `src/board/t3-mcp.ts`**: the snapshot gains `waiting` and `unread` (absent when every read was good), and `Where` an optional `unread`; signed in, a thread with `pendingRequestCount > 0` costs one `t3_pending_request` list call per read, plus one read call per question.
- **`src/board/question-list.ts`**: `RANKS` gains `t3` (between `escalated` and `stops`), plus `T3_GROUP`, `OPEN_IN_T3`, `laneCards` and `needsYouCount`.
- **`src/board/marks.ts`** `leadOf`: also knows "The PM needs you:" and a T3 need's "Waits in T3:".

## Verified

- What T3 gives, signed in and out: log `Found:` 2026-12-06 (`t3_pending_request {action: list}` → `{"requestIds":[]}`, its description "approvals are not listed"; `t3 thread show --json` keys).
- An older braid never meets a `t3:` request: log `Found:` 2026-12-06, plus `git diff origin/main -- src/braids/requests.ts` (45 additions, 1 changed comment line), plus test "an older reader".
- One request per prompt across refreshes and a restart, met when cleared, the PM woken once, a failed thread read kept: `test/board-t3-requests.test.ts` and `test/board-t3-mcp.test.ts`, 18/18 pass after the fix.
- Shows in the group, Needs You, the programme card; one push with a Thread button to the waiting thread: the same test file ("the demo board …"), and `run/demo-board-t3-requests.png` and `run/demo-programme-pm-needs-you.png`.
- The banner and the lane count read one function and agree on a mixed set: test "the banner and the Needs You lane …".
- braid never approves or answers in T3: the board's T3 calls in the diff are `t3_pending_request` with `list` and `read` only (asserted in the first test), and `thread send` to the PM only (the fake runner asserts only `thread send` is called).
- The gate:
  - The run on the chosen 78 test files (every test importing a changed module) had 2 fails, both fixed and rerun: 44/44 pass.
  - After merging the braid branch (0086/G), `npm run verify -- -Tests ""` (an empty list by mistake, so the picker's every-test set): exit 0, docs-gate passed, 1362 tests, 1361 pass, 0 fail, 1 skipped, 696 s. Log `Measured:` 2026-12-06.
  - After the review fix, the same mistake again (every test): exit 0, docs-gate passed, 1363 tests, 1362 pass, 0 fail, 1 skipped, 697 s. Log `Measured:` 2026-12-06 10:05Z.

## Assumed or not checked

- inferred: the shape of `t3_pending_request` `read`. No question was pending to observe, so `questionText` reads the first of `question`, `text`, `prompt`, `header` or `title` (also inside `request` and its first `questions` entry), else "A question waits for your answer in T3".
- assumed: the board's own sign-in may call `t3_pending_request`. If it can't, the call fails, `questions` is null, and the board falls back to the signed-out neutral request.
- assumed: a thread waiting on a prompt is running in T3 (`running` or `waiting`), so the board shows it. A waiting thread T3 lists otherwise wouldn't be read.
