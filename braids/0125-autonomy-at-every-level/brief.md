---
id: '0125'
title: "Autonomy at every level"
status: Outline
labels: ["kind:goal"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-04: autonomy is set at every level, and when a PM runs braids there are two autonomies: the coordinator's (what it decides before asking the PM) and the PM's (what it decides before asking the user). Today a PM-run braid gets preset `free` plus a pasted paragraph in its brief's `## Autonomy` section; that paragraph goes away.

What changes:

1. **No new presets.** The PM's autonomy uses the same presets as a coordinator's (`careful`, `steady`, `free`, or a project's own under `autonomy/`), read from the PM's side: `careful` forwards almost everything to the user; `steady` decides cheap, internal things itself and forwards what is expensive to reverse (the platform, the product's form, contracts between braids, data, security, outward); `free` decides everything and logs it. Today's PM rule ("the cost of reversing") is `steady`.
2. **The levels, the more specific one winning:**
   - braid package: the shipped presets; a project may add or replace one as `autonomy/<name>.md`;
   - project, `BRAID.md` front matter: `autonomy: <preset>` (default for braids nobody else sets) and `main: user | pm | coordinator` (who merges into `main` in this repository; nothing below can loosen it);
   - programme, the plan file's front matter: `autonomy: { pm: <preset>, braids: <preset> }`: the PM's own, and the default for the braids this PM launches, whose "ask me" goes to the PM;
   - one braid, its brief: `autonomy: <preset>` and free-text exceptions in `## Autonomy`.
   A coordinator: the brief's, else the programme's `braids:`, else `BRAID.md`'s, else `careful`. A PM: the programme's `pm:`, else `steady`.
3. **Defaults (the user):** coordinator `steady`, PM `steady`, and `continue: no` by default (the next item waits for a go). How `continue` is set per level (a key beside the preset, or a preset variant) is decided in planning.
4. **The PM's thread is read from the plan file**, not from a pasted line: a braid the PM launched sends its asks and handovers to the PM because the plan file names it.
5. **The user sets it in chat** ("this programme: PM steady, braids careful"; "this braid: free"); the PM writes it into the plan file or the brief.
6. **Checks in code:** `braid autonomy <id>` prints which level each value came from; `braid check --plan` validates the programme keys; `braid accept` refuses a merge into `main` that `main:` doesn't allow.
7. **Docs:** docs/autonomy.md describes the levels with one worked example (a question travelling coordinator → PM → user).

## Working at the end

The user says "this programme: PM steady, braids careful". The PM writes it into its plan file. A coordinator of that programme wants a new runtime dependency: `careful` says ask, so it asks the PM; the PM's `steady` says a new runtime dependency goes to the user, so it is forwarded. Another coordinator wants to reshape a module: the PM decides it and logs it. `braid autonomy 0130` prints "careful (programme pm/<slug>)" and "main: user (BRAID.md)". No brief carries a pasted PM-run paragraph.

## Open questions

- How `continue` is set per level (a key beside the preset or a preset variant), with the user's default `continue: no`.
- Migrating running PM-run braids from the pasted paragraph (read both for a while, or convert in one go).
- Whether a programme may tighten `main:` for its braids (never loosen).
