---
id: '0086/H'
title: "Skills: holds that hold, finishing a programme"
status: To Do
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0086/C', '0086/E', '0086/F', '0086/G', '0086/J', '0086/K', '0086/L']
order: 80
---

## Goal

The braid skills match what 0086 and 0080 built, in fewer words than today ("don't overblow skills, try to see how to make easier"; one checked CLI call over prose rules): the board stops a held braid's threads and sends the hold text itself, so the skills only say to answer it with its `Held:` line and to treat it as stronger than any queued or woken work; the PM holds by one command, not by forwarding by hand; a programme's hold is the per-braid record, not the plan file; and the PM asks once to close a finished programme, which the user closes.

Expected size: about 60 lines changed in 8 files, with fewer words in total than before.

## Start here

- First: if `origin/main` has commits touching `.agents/skills/` that the braid branch lacks, merge `origin/main` into your branch before editing and resolve its conflicts in this PR.
- Idea 2026-11-25-b1yb on branch `braid-inbox` (`ideas/2026-11-25-b1yb.md`): the five causes of a hold that didn't hold; causes 1 to 3 and 5 are what agents do with a hold. Leftover 2026-11-28-jyqo (`leftovers/`): the skills' Hold steps still describe forwarding by hand, which a signed-in board now does (0080/E).
- 0086/C's, E's, F's, G's, J's and K's report.md: the commands (`braid pause --hold|--programme|--all`, `braid resume`, `braid resume --all-holds`, `braid long`, `braid programme close`), the hold and go texts, the `Held:` reply, the new reminder wording, the T3 approval requests.
- The skills are self-contained (0119): each states its own rules, so a rule lives in each skill that acts on it, said once. Read `.agents/skills/braid/SKILL.md` ("Coordinator habits": the board's messages, "Wait once"), `references/autonomy.md` ("Hold"), `references/limits.md` (how the pause texts are handled: the hold texts follow the same pattern), `references/fast-lane.md` ("Hold"); `.agents/skills/braid-worker/SKILL.md` (the pause text, "Wait once for a long command"); `.agents/skills/braid-reviewer/SKILL.md` and `.agents/skills/braid-researcher/SKILL.md` (whether they need a line); `.agents/skills/braid-pm/SKILL.md` ("Hold", the board's messages, the plan's front matter), `references/plan-format.md` and `assets/plan.md`.

## Change

- Coordinator, worker, sprinter, reviewer, researcher: on the board's hold text, do what it says and end the turn with its `Held:` line; until Go, a wake (a PR watch, a queued message, a task result, a merge message) is noted and the turn ends; Go is the board's go text or the user's own word. A hold from the user in chat is recorded with `braid pause --hold`, which reaches the threads by code. A merge asked while the braid is held waits for Go.
- PM: a hold is one command (`braid pause <number> --hold`, `--programme <slug>`, or `--all`), and Go its `braid resume`; drop the hand-sent `Hold from the user` and `Go from the user` messages the board now sends (jyqo). The plan's `hold:` is written only for a programme with no open braid (0086/G); `state: held` is no longer written; row states are no longer hand-kept beyond `dropped` and `stopped`. When every row is done, ask the user once to close the programme (`braid ask pm/<slug>` with Close and Not yet); the close is the user's.
- The board's messages: "Gentle hourly reminder" becomes the reminder's new wording (0086/J: after 1 h, then 3 h, then every 6 h) wherever a skill matches on it. A T3 approval request (0086/K) is the user's; agents don't answer it.
- Long jobs: where a skill says to wait once for a long command, add that it is declared first with `braid long` (0086/J), so it isn't marked a Long turn; one clause, not a new rule.
- Keep each change to the lines that must change; remove rules these replace. Count the words of every changed skill file before and after.
- Shared: the skills, read by every coordinator, worker, reviewer, researcher, sprinter and PM, in this repository and in the projects that installed braid.

## Already decided

- Skill changes are made only because the user asked for them (this goal); the user merges them. This strand's PR into the braid branch goes to the PM and the user, not merged under the preset.
- Texts the board sends are self-contained; the skills only say to follow them.
- From the 0086/J review (#423): the reminder no longer says "Gentle hourly reminder"; a turn of 60 minutes or more gets a Long turn mark and a push unless declared with `braid long`.
- From the 0086/D re-check (#421): a forwarded handover on a held braid has a Merge button, as Q1 allows, but the board's merge message reaches the coordinator at once; the coordinator waits for Go.
- A programme with no open braid is held by the plan's `hold:` alone (replan 2026-12-06, see 0086/G); every other hold is the per-braid record.

## Out of scope

- Any product code. `AGENTS.md`, `CLAUDE.md`, `BRAID.md`.

## Completion

- [x] The coordinator, worker, sprinter, reviewer and researcher skills say that a hold text wins over queued or woken work and how to answer it, and that a merge asked while held waits for Go
  Proof: the diff of each skill, quoted line by line in report.md; `rg -n "Gentle hourly"` over `.agents/skills` finds nothing.
- [x] The PM skill holds and goes by one command each with no hand-sent hold or go messages, writes the plan's `hold:` only for a programme with no open braid, keeps no hand-kept row states but dropped and stopped, and asks once to close a finished programme
  Proof: the diff of braid-pm's SKILL.md, plan-format.md and assets/plan.md in report.md; `braid check --plan` passes on assets/plan.md as changed.
- [x] The changed skill files have fewer words in total than before
  Proof: `wc -w` of each changed skill file before and after, in report.md's Verified section, with the totals.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- Coordinator (`braid/SKILL.md` "The board's messages" and the long-command line; `references/autonomy.md` "Hold"; `references/fast-lane.md` "Hold"): the hold text wins over any wake, answered with its `Held:` line; Go is a `Go from …` text; a merge asked meanwhile waits for Go; the user's chat hold is `braid pause <n> --hold … --by user`; `Gentle reminder:`; a T3 approval request is the user's; a turn expected past an hour is declared with `braid long`.
- Worker: the Pause bullet becomes one bullet for the hold and pause texts; `Resume:` or `Go from …` resumes; `braid long` in "Wait once".
- Reviewer, researcher: one line each (the hold text wins; end with `Held:`).
- PM: Hold by one command each (`--hold`, `--programme`, `--all`), no hand-sent hold; front matter `state` written `running` or `stopped` only, `hold:` only for a programme with no open braid; row states read from the braids, only `dropped`/`stopped` hand-kept; the close question once every row is done; `Gentle reminder:`; T3 approval FYIs need nothing.
- `plan-format.md`, `assets/plan.md`: the same, with the plan check run on the template.
- `wc -w` before and after on each changed file; the gate on the tests that read skill files.
