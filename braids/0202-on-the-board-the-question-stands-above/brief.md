---
id: '0202'
title: "On the board the question stands above its context, and the context is easy to read"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The user sees at once what a request on the board asks, and can read its context quickly: the question comes first, the context under it, in short labelled parts.

## Start here

- `web/src/Questions.tsx`: the roomy card draws the context (open, can be folded), then the question, then the options. This is the card the user works from.
- `web/src/Md.tsx`: `ContextBox` and `Md`. A context is already drawn as Markdown.
- The other places, in `web/src/App.tsx` (`PmLine`, `NeedLine`, the details, the request's row, `OneNeed`), already put the question first.
- `src/cli` help and `docs/` for `braid ask --context-file`; `.agents/skills/braid/SKILL.md`, "Talking to the user", the line "Every request and handover carries `--context-file -`"; `.agents/skills/braid-pm/SKILL.md`, "Answering coordinators".

The cause: the card was drawn context first. The agents write the context as one long paragraph, because nothing tells them that it is Markdown and how to lay it out.

## Plan

Card order and spacing in `web/`, one `withoutOwnLetter` for every place an option shows, the refusal in `contextFlag`, the programme's need through `inactiveOf`, the folded line in `braid ask`, then skills, docs and pictures. One new test file.

## Change

1. In the roomy card the question stands above the context, then the options. Folding the context moves neither the question nor anything above it.
2. A context's paragraphs, bold labels and lists have clear spacing in the card and in the smaller boxes, at phone and desktop width.
3. An option written with its own letter ("A: both directions") shows the letter once, not twice, on the board and in what `braid ask` prints. The stored text stays as it is, and an answer is recorded as before.
4. The skills say in one sentence how a context is laid out: short parts, each opening with a bold label (**Where**, **What this is about**, **What was checked**, **What your answer unblocks**), lists for more than two facts. The braid skill has the rule and the PM's skill refers to it. No longer than it has to be.
5. The command holds the rule, so no agent has to remember it: `braid ask` and `braid handover` refuse a context longer than about 400 characters that has no bold label opening a part, before anything is stored, pushed or sent. The message shows the layout to copy, so the next try succeeds. A short context passes as it is, and so do the requests braid's own code opens and the ones already stored. `braid forward --note` stays as it is (one line). The command's help says it too.
6. A programme is in Needs You only for a request that is active. Today a PM's question about a queued, held or not started braid (`--about`, without `--before-start`) puts the programme's card under Needs You with the ❓ mark, while the panel counts 0 and the card says "No open requests" (`inactiveOf` in `src/board/questions.ts` against `need` in `src/board/programme.ts`; `RequestChip`'s programme count). Use the one rule of `inactiveOf` for the programme's need, its mark and its section. When all its open requests are Not active, the card's chip says so as a braid card's does ("❓ 1 · not active") instead of "No open requests", and a click opens them. `braid ask --about` such a braid without `--before-start` says in one line that the question will be folded under Not active.
7. `docs/board.md` and its pictures, where this changes them.

No stored data changes and no new option. If one is needed, stop and say so.

Out of scope: pictures in a request, which get a braid of their own.

Expected size: about 100 lines of code and 100 of tests.

## Already decided

- The user, 2026-12-25: "I would like to move the question before the context because sometimes you open the context and you don't see the question to which it pertains".
- The user, 2026-12-25: "now questions are not very well formatted. For example the sections [...] are not in bold so it's quite hard to read them".
- The user, 2026-12-25: "what I meant to have this somewhere so that questions go out formatted".
- The user, 2026-12-25, on a programme's card under Needs You that said "No open requests": "weird: it sits in Needs You while there are no requests".
- The PM, 2026-12-25: a refusal by the command instead of only a sentence in the skills, because the programme leans on reliable calls and not on rules agents must remember. It works in every project once braid is installed.
- The PM, 2026-12-25: a page change that is easy to take back, so pictures in the PR stand in for mockups. The sentence in the skills is part of what the user asked for; the user merges this PR.
- The PM, 2026-12-25: it starts after #812 (0200, A programme's hold shows on its card) is in `main`: it is, as 673ef0d9. Merge `main` in first.

## Completion

- [x] In the roomy card the question stands above the context, open or folded, on a phone and on a desktop
  Proof: a test, and before and after pictures in the PR, on test data with made-up names.
- [x] A context with labelled parts and lists is easy to read in every place the board shows it; an old one-paragraph context still shows whole
  Proof: pictures of both.
- [x] An option that carries its own letter shows it once, and its answer is recorded as before
  Proof: tests, also for an option without a letter and one whose text merely starts with a capital.
- [x] A long context without labelled parts is refused by `braid ask` and `braid handover` with the layout to copy, and nothing is stored or sent; a labelled one, a short one and the requests braid's own code opens pass
  Proof: tests for each case.
- [x] A programme whose only open question is Not active isn't under Needs You and has no ❓ mark; its card says "❓ 1 · not active" and a click opens it; with an active question, a forwarded one or a stalled PM it is under Needs You as before
  Proof: tests for each case, and a picture.
- [x] The braid skill says how a context is laid out, and the PM's skill refers to it
  Proof: the diff.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [ ] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link.
- [x] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

The project default. No local tests, builds or gates beyond what the pictures need: CI stands in (the user, 2026-12-23: "Ci rule yes"). Don't install braid on this computer or touch the running board. Stop no process but your own.
