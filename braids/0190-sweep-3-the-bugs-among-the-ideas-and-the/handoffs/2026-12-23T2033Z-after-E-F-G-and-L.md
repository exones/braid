UTC time: 2026-12-23T2033Z
Moment: after 0190/E, F, G and L merged into the braid branch
Written from thread: mcp:9d6985f0-4a9c-4409-bd24-d626d1faf9a3
Previous hand-off: 2026-12-23T0451Z-after-A-and-K-in-main.md

# Where each strand stands

- Merged into the braid branch today, not in `main` yet: 0190/G (Programme card, sprinters and metrics: right words and numbers, #704), 0190/F (braid check and launch: clearer refusals and warnings, #708), 0190/E (braid accept says what happened and what to do next, #705), 0190/L (The last word after a release matches the braid's place in the line, #714). Each has its log entry.
- In `main` already: A, B, C, D and K.
- 0190/H (Scratch runs never touch the real T3 or its sign-in): waits for 0097/A with 0097/J. `braid next` calls it ready, because that wait is only in its brief. The user approved it (lazy-garden-2ap5); if the work goes beyond the brief, stop and bring it back.
- 0190/I (Clean says why it keeps things; requests under an open plan): waits for 0088 and 0097/A. 0187 is in `main`.
- 0190/J (docs): last.

# The exact next step

1. The PM wants E, F, G and L in `main` now, as an early PR. `origin/main` at 4f0ca4e11 (with 0194/B and 0192/B) conflicts with the braid branch in three files; I tried the merge and aborted it:
   - `src/board/wake.ts`: 0190/L's stay-put note (`stay`, `stayFor`, `read`) against 0194/B's changed answers (`before`, `changedWakeMessage`, `messageFor`, the notice check). Both must hold: a changed or late answer that reaches a coordinator told to stay put carries the note too, and the `due` check has to build the same message, or it never sends. `tell` calls itself again without `read`.
   - `src/commands/done.ts`: 0190/E's `mergePr` against 0194/B's `answersHeard` right before the merge. Keep both, in that order: `answersHeard`, then `mergePr`.
   - `docs/cli.md`: the `braid accept` row; keep both texts.
2. A coordinator doesn't fix product code, so make it a new last strand (0190/M is the next letter), no dependencies: "Main merged in: the wake and accept keep both changes". Its worker merges `origin/main` into its branch, resolves the three files, adds a test for a changed answer to a coordinator that must stay put, and opens a PR into the braid branch. Deep review of the resolution. A conflict outside `braids/` is a `quality` stop case: the request is open with the PM; merge the strand only after the answer.
3. Then the early PR into `main` from a branch of its own (like `braid/0190-early-k`), cut from the braid branch, with `main` in it; review, green CI, `braid handover --to pm`. The PM merges after a live check.
4. After that H and I when their waits end, J last, then Finish.

# Not in the brief or the log

- Rules for this PC until the PM says otherwise: no local tests (CI only, one `npm run typecheck` is fine), stop no process, run no script that lists processes, no command loops, no bursts of parallel commands. The PC's virus protection cut its network over that. Every agent gets this in its brief.
- From 2026-12-24 07:00 only one braid runs at a time; everything must be pushed at a clean point by about 06:30.
- CI in place of the local gate (smooth-button-lyko, option B) was given for E, F, G and L only. 0192/B changed the skills and BRAID.md in `main` on who runs tests: read them after the merge; a new strand's gate box should follow them.
- A test that must fail on the old code runs in CI: a throwaway branch `probe/...` with the new tests over the old `src/`, as a draft PR titled "Do not merge", closed and deleted after its log is read. Ubuntu answers in about 5 minutes. It found a test that proved nothing.
- For the final PR's recap, to the user: `scope`, the gate box of E, F, G and L was changed to CI's full suite by the PM.
- Not looked at in a browser: the page changes of 0190/G. For the live check.
- Models: workers and reviewers on Claude_Everix, claude-sonnet-5-6, effort medium (launch prints another model for reviewers); tier L on claude-opus-5-6.
- `braid clean` for 0190/E, F, G and L kept every checkout, because T3 didn't answer within 60 s. Run it again, one item at a time.
- Decisions went to the PM after G and F; E and L are the first two merges since.
- Leftovers of the wave: 2026-12-23-fj6a, -iexz, -s9cu, -dal8, -uiua, -iprc.

# Running and open

- No child runs. No strand PR is open. No PR is watched.
- Open requests: the fresh session, and the merge conflict with `main`, both to the PM (`braid requests` shows the names).
