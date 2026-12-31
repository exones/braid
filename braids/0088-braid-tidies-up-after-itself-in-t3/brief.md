---
id: '0088'
title: "braid tidies up after itself in T3"
status: In Progress
labels: []
dependencies: []
related: ['0080', '0083', '0085', '0087']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine, row P35, for the user's machine: braid stops leaving load behind in T3. T3 rechecks every unsettled, unarchived top-level thread with a branch each minute (35 such threads were braid's); it keeps every settled thread's checkpoint refs for ever (5,643 refs in agento slowed every `git for-each-ref`); deleting a parent leaves its subagents behind (806 settled subagents still active on 2026-11-28, 570 of them with a deleted parent); and braid's own git calls start fsmonitor daemons in everix4's 82 worktrees. Evidence and recipes: `braids/0083-how-braid-can-read-t3-lightly/report.md` ("Recommendation for braid" 5, 8–10; part 5; "What else loads the machine"), helper scripts in `~/.braid/artifacts/agento/0083/` (`seg.mjs`, `unmatched.mjs`, `prune-refs.ps1`). Performance is the priority. On 2026-12-22 drive C: filled to 0.4 GB free with leftover worker checkouts (149 folders for everix4, 50 for agento); the PM added 0088/G and 0088/H for that, from the user.

Re-planned 2026-12-22 (the PM, as the user's proxy): 0184 (The board tidies T3 threads by itself) now settles finished braids' threads, and 0080 (The board talks to T3 directly) gives braid its own T3 client, so the settling strand and the CLI-call strand are dropped and the rest uses that client.

What a user can try at the end: `braid t3 prune-refs` in dry run lists only safe refs, and applied removes them; the board archives settled subagents whose parent is deleted; a gate or `braid` command in an everix4 worktree starts no fsmonitor daemon; the board removes leftover checkouts by itself, and `braid doctor` and the board show what is left, its size, and a low-disk warning.

## Strands

| Strand | What | Tier | After |
| --- | --- | --- | --- |
| 0088/A | braid's git calls start no fsmonitor daemon: `-c core.fsmonitor=false` in braid's git runners, and the env equivalent for the gate braid runs | S | |
| 0088/B | Dropped 2026-12-22: already in `main` (0159/E's clean memo, D107's one acting board, 0080's signed-in reads) | | |
| 0088/C | Dropped 2026-12-22: replaced by 0184 | | |
| 0088/D | `braid t3 prune-refs`: 0083's rule, dry run by default, the live list over braid's T3 client, also a `braid clean` step | L | |
| 0088/E | The board archives settled subagents whose parent is deleted | M | |
| 0088/G | braid finds and removes leftover checkouts: the whole-project `braid clean` also covers Dropped items, closed PRs, orphan folders and checkouts kept for a slow T3, and the acting board runs it by itself | L | |
| 0088/H | braid doctor and the board show leftover checkouts and low disk, with artifact and NuGet totals; `braid clean` prunes Done braids' old artifacts, keeping cited files | L | G |
| 0088/M | The board's hourly clean has its own off switch (`clean-sweep: off` in BRAID.md) | S | K |
| 0088/N | clean sees new files whatever git is set to (the review of the early PR) | S | M |
| 0088/O | clean keeps what it can't be sure about: the live check's findings (the early PR) | L | N |
| 0088/P | clean checks every folder's other users: the second live check's findings (the early PR) | L | O |
| 0088/V | A reviewer's or checker's folder goes once it has reported, also while its item runs | L | U |
| 0088/I | A stopped removal of a checkout with submodules is finished by the next clean (what is left of the old 0088/I) | L | V |
| 0088/W | `braid clean` ends with a table of what is left; the small texts of the last live check | M | I |
| 0088/X | `braid clean` lists Claude's scratchpads and removes old ones of finished helpers | L | W |
| 0088/Y | clean never deletes through a junction that names a volume (the live check of the second early PR) | S | |
| 0088/F | Docs: braid tidies up after itself in T3 | S | all |

Approved by the PM on 2026-12-29 (proud-anchor-sojl): V, I, W, X, then an early PR into `main`; then D, F and the final PR. 0088/L is dropped: finished checkers' folders move to 0088/V, the wrong reason text to 0088/W.

Run order: A, G, H, D, E, F (G and H first, as the disk is full); one worker at a time. 0097 (The board never waits on git or t3) works in the board's process-spawning code at the same time: merge `main` into this braid branch before each strand starts, and tell the PM when a strand touches the same files.

## Already decided

- The PM, 2026-12-22, from the user ("Why can't braid clean do / see if some should have been removed but were not?"): add a project-wide leftover-checkout sweep and a `braid doctor` and board view with sizes and a low-disk warning, as strands of 0088; a data case under steady, so it goes to the user before it merges.
- The PM, 2026-12-22, as the user's proxy: drop 0088/C (replaced by 0184, merged as 4c2536a); narrow 0088/E to settled subagents whose parent is deleted; drop what of 0088/B is already in `main`; no older braid versions run anywhere, so no compatibility with older braid code, but existing data (records, `.braid/` state) still loads.
- The user, 2026-11-28, on 0083's follow-ups (c, d, e and the CLI cache): "So otherwise I agree with your propositions"; performance is the priority.
- The PM, 2026-11-28: 0080's auto-settle-off strand (0080/G) was dropped by the user (q-htgo, "M. B"), so coordinators auto-settle as T3 does today, and settling here is about the threads T3 leaves unsettled. The live list on 2026-11-28 (`t3_thread_list {allProjects: true, settled: false}`, 60 threads) shows which: completed coordinator threads of finished braids (in several projects), finished top-level worker threads (everix 0012/A, 0014/B, 0014/C, 0014/E, 0015/D, 0017/A; dctl-studio 0013/G, 0014/B, 0015/B, 0016/B; braid 0078/L) and a completed review subagent (everix 0035/D).
- Superseded 2026-12-22 (0080 and 0184 are in `main`; D and E use braid's T3 client): 0080's coordinator, 2026-11-28: 0080 builds nothing for settling; braid's skill steps settle coordinators and their children. braid's code has no T3 MCP client until 0080 is in `main` (days away): its client is `src/t3mcp/` (`client.ts`, `mcpClient(endpoint, token)`) on `braid/0080-the-board-talks-to-t3-directly`, the token from 0080/D's `src/t3/secret.ts`, settings in `~/.braid/t3.json`. So in this braid, commands apply only what needs no T3 write (git refs), and T3 writes (settle, archive) are made by agents with `t3_thread_organize`. Wiring the commands to 0080's client is a later item, not this braid's.
- T3's CLI (`t3 thread list|start|send|show`) has no settle, archive or delete. T3's MCP `t3_thread_organize` settles, archives, unsettles and unarchives; nothing deletes a thread. A thread's settle of itself applies at turn end.
- The checkpoint ref rule (0083 part 5): prune a thread's refs when it is archived or deleted, or when it and its parent are both not live; never touch live threads, children of live parents, or `pre-rewind` refs. Live = in `t3_thread_list {projectId, includeSubagents: true, statuses: [queued, preparing, starting, running, waiting]}`. Segment = base64url(first 32 hex characters of sha256(scope id)), scope id `checkpoint-scope:thread:<encodeURIComponent(threadId)>:name:<encodeURIComponent(name)>`, name `root` or `repository:<path>`.
- T3's store is read only read-only, and only where no T3 interface gives the fact (the scope table, archived and deleted threads, parents), as 0083 did: `node:sqlite` with `?mode=ro` and `readOnly: true`, one indexed `SELECT` per need. Never a read-write open, VACUUM, checkpoint or `t3 doctor`.
- Live checks never write to the real T3 store or the real `~/.braid`, never prune refs in `C:\code\everix4` (read-only for agents), and never settle, archive or message real threads: scratch repos, a synthetic store, a fake `t3`, and scratch threads (`t3_thread_launch` `scratch: true`) only where a real T3 call must be shown.
- Related to 0083 (How braid can read T3 lightly, merged): this braid builds its recommendations 5, 8, 9 and 10.
- Done 2026-12-22 (0085 is in `main`, merged into this branch): related to 0085 (braid clean works in repos with submodules, on `braid/0085-braid-clean-works-in-repos-with-submodules`): it changes `src/commands/clean.ts` and merges into `main` first; B and D merge `main` in before touching `clean`.
- Superseded 2026-12-22 (0080 is in `main`; 0088/B dropped): related to 0080 (The board talks to T3 directly, on `braid/0080-the-board-talks-to-t3-directly`): it owns the MCP reader and the signed-in read path. B stays in the CLI read functions of `src/board/t3.ts`: no change to the T3 snapshot's shape, `Where`/`showThread`, or the `failures` source in `src/board/inputs.ts` and `src/board/failure.ts`. B keeps its value after 0080 (signed-out hosts, `access: cli`). This braid merges into `main` before 0080.
- Related to 0087 (Lighter local gates, on `braid/0087-lighter-local-gates-a-step-runs-only-its-tests`): it pins git settings for test repositories. A changes braid's runtime git calls only, not test setup.

## Out of scope

- Deleting T3 threads (no T3 interface does it), and settling or archiving the user's own threads.
- Settling and snoozing braid's threads (0184).
- Other `braid doctor` checks from P18 (path rules, a `cleanup:` field).
- An automatic `git gc` (D may offer it as an opt-in flag); T3's per-turn checkpoints, logs, PR sweep and the upstream asks (the user's).

## Completion

- [ ] braid's own git calls and the gate it runs pass `core.fsmonitor=false` (0088/A)
  Proof: 0088/A's tests and its daemon check in a scratch repository, in its report.
- [ ] `braid t3 prune-refs` lists only refs the rule marks safe in dry run, removes them when applied, and never touches live threads, children of live parents or `pre-rewind` refs (0088/D)
  Proof: 0088/D's tests and its read-only count check on the real repository, in its report.
- [ ] The board archives settled subagents whose parent is deleted, and nothing else (0088/E)
  Proof: 0088/E's tests, its scratch-thread check and its read-only count, in its report.
- [ ] The whole-project `braid clean` finds and removes the safe leftover checkouts (Dropped items, closed PRs, orphan folders, checkouts kept for a slow T3), the acting board runs it by itself, and nothing with work in it is removed (0088/G)
  Proof: 0088/G's tests and its read-only dry run on agento and everix4, in its report.
- [ ] `braid doctor` and the board show leftover checkouts, artifact and NuGet totals with sizes and warn on low disk, and `braid clean` prunes Done braids' old artifacts, keeping cited files (0088/H)
  Proof: 0088/H's tests and a real `braid doctor` run, in its report.
- [ ] A reviewer's or checker's folder goes once it has reported, also while its item runs, and a worker's stays until its item is finished (0088/V); a stopped removal is finished or named (0088/I)
  Proof: 0088/V's and 0088/I's tests, and the PM's live check on scratch projects.
- [ ] `braid clean` ends with a table of what is left: agent, item, since when, size, why it stays (0088/W)
  Proof: 0088/W's tests and the PM's live check.
- [ ] `braid clean` lists Claude's scratchpads and removes only those of finished helpers untouched for 7 days (0088/X)
  Proof: 0088/X's tests, its read-only listing, and the PM's live check on a scratch folder.
- [ ] Docs are true as a whole (0088/F)
  Proof: 0088/F's report lists every doc checked.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

**Trial until 2027-01-01, from the PM (2026-12-30): decide inside the braid.** Decide, log it (`Decided:`) and go on. Ask the PM only when it:
- touches another braid, a shared file or a shared machine;
- changes a format or command others use, or goes against a recorded decision;
- loosens the goal or a Completion box;
- can't be undone, or concerns security, lost data or anything sent outside;
- needs something missing (data, a machine, access, an environment);
- would mean going around a check that refuses;
- still fails after three fix rounds.

What only the user can answer goes straight to the user, not through the PM.

**Trial until 2027-01-01, from the PM (2026-12-30): fewer messages.** Message the PM only for: a request; a finding, risk or change that touches another braid, a shared file or a shared machine; a changed plan or next step; the braid done, dropped, stopped or ready for `main`. A merged strand needs none; other news goes into the log. At a strand's start, the log names the files other braids may change too. Don't answer what asks nothing.
