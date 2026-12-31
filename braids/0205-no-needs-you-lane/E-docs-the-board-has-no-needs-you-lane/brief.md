---
id: '0205/E'
title: "Docs: The board has no Needs You lane"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: ['0205/A', '0205/B', '0205/C', '0205/D']
order: 50
---

## Goal

The docs, the help text and the braid skills describe the board as it now is: no Needs You lane, one place for what waits for the user, and alarms that go to an agent first.

Expected size: about 250 lines in 15 files.

## Start here

- Everything this braid changed, from 0205/A to 0205/D: the braid's log and the reports.
- `docs/board.md` (about 70 lines name the lane), `docs/cli.md`, `docs/braids-format.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/roadmap.md`, `README.md` and its pictures, `src/cli.ts`.
- The skills in `.agents/skills/`: `braid/references/workflow.md` (the lanes' table), `braid/references/limits.md`, `braid-pm/SKILL.md`, `braid-pm/references/plan-format.md`.

## Change

- The docs from `docs` in BRAID.md as a whole. 0205/B, C and D each updated the docs they made untrue, the README's two pictures too, so read them through as one text, against the code, and fix what is left.
- The pictures in `docs/design/board-screenshots/` that `docs/board.md` shows and that still have the lane: a new picture from the demo where the text explains the board of today; where the picture records an older item, say so in its caption or take it out.
- **The skills:** the lanes' table loses the row; "shows the braid in Needs You" becomes what happens now. New, in as few words as possible: what an agent does with an alarm's message (act on it, or say why it is fine; no reply to the board), in `braid` for the coordinator and in `braid-pm` for the PM.
- Past records (`braids/`, `epics/`, old decisions) keep their words.

## Already decided

- The user merges the skill change, with the final PR.
- The skills are edited in `.agents/skills/` only, never where they are installed.

## Out of scope

- Any other change to the skills. Product code.

## What could go wrong

- An agent under the old words waits for a card to reach "Needs You", or takes an alarm for a question and answers the board. Check: search the skills for every use of the lane, and read each changed passage as a coordinator, a worker and a PM would.
- The skills and the board say different times. Check: the times stand in `docs/board.md` once, and the skills name none.

## Plan

1. Search every use of the lane and of its older words in the docs, the help text and the skills; fix each against the code.
2. Take the pictures that explain the board of today again from the demo; mark the others.
3. Change the skill passages, quote them beside the messages in report.md, and write the news text.
4. Docs gate, type check, PR.

## Completion

- [x] No doc, help text or skill names the lane as something that exists
  Proof: the search for `Needs You` over README.md, `docs`, `src` and `.agents/skills`, with each line left and why, in report.md.
- [x] A coordinator and a PM know from the skills what to do with an alarm's message
  Proof: the changed passages quoted in report.md beside the messages 0205/B sends; the skill tests are green in CI.
- [x] The running coordinators and PMs can be told in a few lines what changed
  Proof: the text is in report.md, for the PM to send after the merge.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
