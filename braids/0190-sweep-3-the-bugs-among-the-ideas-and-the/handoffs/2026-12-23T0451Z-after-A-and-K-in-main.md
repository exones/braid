# Hand-off: 0190 with A and K in main

- Time: 2026-12-23T0451Z
- Moment: #689 and #694 merged into `main`, 0190/L added; before E, F, G and L; a long wait for #678
- Written from thread: mcp:9d6985f0-4a9c-4409-bd24-d626d1faf9a3
- Previous hand-off: 2026-12-23T0318Z-after-K.md (this one replaces it; no need to read it)

## Where each strand stands

- Merged into the braid branch and into `main`, checkouts cleaned: 0190/A (#689), B, C, D (#681), K (#694). The braid branch differs from `main` only in `braids/`.
- Planned, none started:
  - 0190/E, F, G and L side by side, once #678 (0187's final PR, Sweep #2) is in `main` and the PM gives the go.
  - 0190/L (The last word after a release matches the braid's place in the line) is new: the three findings of #689's live check, asked for by the PM, plus leftover 2026-12-23-28l5. All of it is in its brief.
  - 0190/H once 0097/A and its fix 0097/J are in `main`. 0190/I once 0088 and 0187 are, and 0097/A with 0097/J for what needs its T3 reads (0097/C is in). 0097's coordinator says when.
  - 0190/J (docs) last.

## Open PRs

None of 0190. #678 is 0187's.

## Children still running

None.

## Open requests

- yellow-kettle-ij3h, to the PM: this fresh session, with the go for E, F, G and L. Asked in the message with it, not answered yet: does the load rule below still hold now that 0192 (gates wait for a slot) is in `main`?
- Closed: warm-violin-hq2j (#689 merged), ancient-tractor-zxqn (#694 merged).

## Decisions and rules not in the brief or log

- Models: Claude_Everix, all effort medium. claude-opus-5-6 for coordinator, spikes, tier L and researchers; claude-sonnet-5-6 for story and task workers and for reviewers. `braid launch` prints other models: override them in `delegate_task`.
- The PM's load rule, given until 0192 was in: at most one local test run per braid at a time, only the tests the change reaches (about 15 files), CI does the rest, no further workers; reviewers rerun no test sets. Not lifted in words.
- Start no worktree with under 30 GB free on C:. Every task says: never use the real board, T3, its sign-in or the home folder, the clipboard or drive F:.
- 0190/H: the user approved it (lazy-garden-2ap5, "Yes, build the switch"). If the work goes beyond the brief (another place for the token, or a change when the switch is unset), stop and bring it back.
- `ideas.md` is with the user (silly-river-5s8y): build nothing from it here.
- A change to decided behaviour, a skill, AGENTS.md or BRAID.md, or a loosened check, is not a sweep fix: it goes to the list for the user.
- Until 2026-12-23 09:00 local time the PM is in free mode: it decides security cases and may merge into `main`. After that `steady` holds again. A PR that changes skills, and a third fix round, always wait for the user.
- Early PRs into `main` come from a branch of their own, because GitHub deletes the head branch at the merge. Check that a strand PR's base is the braid branch before merging it.
- If `braid accept` is refused because of a GitHub stack, unstack it (`gh api -X POST repos/exones/braid/stacks/<n>/unstack`) and accept again; never GitHub's async merge.
- Post the acceptance comment on the PR before `braid accept --merge`, not after.
- `braid handover` finds one open PR per braid (leftover 2026-12-23-r2ri): keep to one early PR at a time.
- Keep hunks small in `src/board/` (0097/D merges last) and in `launch.ts` (0135/A, 0097).
- Decisions were last sent to the PM with the #681 message. Merged by the coordinator since: 0190/A and 0190/K. The next merge is the third: send the PM `braid decisions 0190 --since 2026-12-23` then.
- Evidence for 0190/E: `braid accept` merged 0190/C, then failed at its log step (a git ref lock); the log entry was written by hand.

## Next step

When #678 is in `main` and the PM says go: merge `origin/main` into the braid branch, check that the briefs of E, F, G and L still hold on the new code and that their files don't overlap, then launch their workers (side by side, or one after another if the load rule still holds).