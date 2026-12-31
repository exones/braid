---
id: '0088/X'
title: "braid clean lists Claude's scratchpads and removes old ones of finished helpers"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0088/I']
order: 38
---

## Goal

`braid clean` also lists Claude's scratchpads: the temporary folder each Claude chat gets on this computer. It removes those of chats braid started whose agent has finished and that nobody touched for 7 days. Other chats' scratchpads are only listed.

Expected size: about 500 lines in 6 files, half of them tests.

## Start here

- The layout on Windows, seen on 2026-12-29: `<temp>/claude/<16 hex>/<chat id>/` with `scratchpad`, and sometimes `tasks` and other files. Find Claude Code's documented location and settings for it, and the layout on Linux, before the plan is written; a location that isn't sure lists nothing.
- T3's database ties a chat to a thread: `orchestration_v2_projection_provider_threads`, the native id in `payload_json`. `src/t3/store.ts` and `src/t3/thread-folders.ts` read that database.
- `src/braids/artifacts.ts`: how the artifact prune deletes listed files only, treats links and records what went.
- `~/.braid/sizes.json`: sizes kept between runs.

## Measured on 2026-12-29 (read-only, one pass, one computer)

- 16,981 chat folders, 42.5 GB, 1.05 million files; the pass took 7 minutes with Node, so it can't run in every clean. 16,033 folders have no file; nearly all of those belong to no T3 thread.
- By the age of the newest file, against T3's threads (by title form, so close, not exact):

| Chats | 7 days or older | Younger |
| --- | --- | --- |
| braid's helpers (subagents) | 3.7 GB | 17.5 GB |
| braid's coordinators and PMs | 0.05 GB | 2.7 GB |
| other chats | 2.2 GB | 16.4 GB |

- So the 7-day rule frees about 4 GB now, over all projects, and from then on keeps the folder from growing without end.

## Change

- **Chats braid started:** a T3 subagent thread of this project with a title braid gives its helpers (worker, reviewer, researcher, sprinter, checker), tied to the chat by the database. A chat tied to several threads, to none, to a top-level thread or to another project's is another chat: only listed.
- **When a scratchpad goes** (whole-project run, `--yes`): the thread has stopped (`childGoesOn`), its last run ended at least 7 days ago, and no file in the folder is younger than 7 days. Ask the database first, so only candidates are walked.
- **Always kept and named:** one that holds a git repository or worktree, one with a file named in a braid's texts (the artifact prune's citation rule), one that can't be read whole, and everything when the database can't be read.
- Links and Windows junctions go as links; what they point to is never opened, measured or deleted. Only files listed before the deletion go. Each removal is asked for again right before it starts, and is recorded with name, item, size and date, as the artifact prune does.
- **The list:** its own short section of the output, one line per scratchpad of 100 MB or more, and one line for the rest (how many, how big, how many empty). 0088/W later folds it into its table. Sizes come from `~/.braid/sizes.json` within today's time limits, `?` when not measured yet.

## Already decided

- The user, 2026-12-29 (wooden-chair-ozt6, "A"): "`braid clean` also lists Claude's scratchpads of chats braid started, and removes those untouched for 7 days whose agent has finished. Other chats' scratchpads are only listed."
- Claude's transcripts are not touched. What is deleted can't be got back, so the report says it, and the dry run lists every folder first.
- Coordinators and PMs are only listed: the user goes back to them, and they hold 0.05 GB of the old ones.
- No agent runs a real clean of a whole project, removes a real scratchpad or writes to T3's database: tests use scratch repositories, a scratch home and a synthetic store (0088/K's).

## Out of scope

- Temporary folders of other agents (Codex, Cursor), and folders agents made directly in Claude's temporary folder: counted in one line, never removed. A shorter age than 7 days.

## Failure modes and required tests

Each kept case is a test that fails when its rule is loosened: a running or waiting agent; a file younger than 7 days deep in an old folder; a person's chat; another project's; a chat with two threads; a repository inside; a cited file; a junction to a folder outside, whose content must survive; the database missing, locked or changed; a chat that starts again between the check and the removal; a stop in the middle, finished by the next run.

## Plan

1. `src/t3/chats.ts`: which chat is which helper's, from T3's database, one indexed query per thread and per chat. `StoredThread` gains the folder of its project.
2. `src/braids/scratchpads.ts`: Claude's documented temporary folder, the chats' folders in it, the rule, the removal of listed files only, and the list. It reuses the artifact prune's walk, git check, delete and record (`artifacts.ts`, `pruned-record.ts`), the citation rule with another path pattern (`citations.ts`), and `measure` (`sizes.ts`).
3. `src/commands/clean.ts`: called at the end of a whole-project run, with the folder handed in by the command line alone, so no test or other caller reaches the real one; `test/support/git-pin.ts` moves the default one for every test too.
4. `test/clean-scratchpads.test.ts`, the docs, the read-only listing (`run/list-scratchpads.mjs`), report.md.

## Completion

- [x] A whole-project `braid clean --yes` removes exactly the scratchpads the rule names, and a dry run lists them first
  Proof: tests with a scratch temporary folder and a synthetic store; each kept case above fails when its rule is loosened.
- [x] A link or junction in a scratchpad never takes its target with it
  Proof: a test on Windows and one on Linux whose target still has its files afterwards.
- [x] Other chats' scratchpads are listed with their size and never removed
  Proof: tests, and a read-only dry listing on a real computer in report.md: counts and sizes per kind, no title or path.
- [ ] A clean of one item or braid neither walks nor names scratchpads, and the listing keeps to the time limits
  Proof: a test that counts the folders read; the time of the real listing in report.md, first run and second.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (docs/cli.md, docs/getting-started.md if it lists what braid removes, docs/decisions.md, the help text), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI's full suite is the proof of the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
