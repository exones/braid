---
id: '0190/H'
title: "Scratch runs never touch the real T3 or its sign-in"
status: Planned
labels: ["kind:task", "tier:L", "ask:security"]
dependencies: []
order: 80
---

## Goal

One documented switch keeps a scratch home, a test board or a live check away from the real T3 and its sign-in, and both ways of reading T3 are proved to agree.

Expected size: 4 entries, about 9 h of work by triage.md's estimates.

## Start here

- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/triage.md`: the rows with verdict `fix -> 0190/H`, each with what is wrong, where, and the shape of the fix.
- `braid inbox show <id>` for each entry's full text (once taken, `braid inbox --all` finds them). For an id with a part number, only that part is this strand's.

## Change

- 2026-11-28-ay1m, Scratch runs can use their own T3 sign-in entry (2h): `src/t3/secret.ts`, `docs/development.md`
- 2026-12-22-qg04(1), One switch keeps scratch runs away from real T3 (3h): `src/t3/secret.ts`, `src/t3/signin.ts`, `src/board/t3.ts`, `src/commands/board.ts`, `docs/development.md`
- 2026-12-22-uw7l, Test that accepting work uses the fast T3 read (1h): `test/t3-cli-signed-read.test.ts`
- 2026-12-22-6ubw, Check both ways of reading T3 agree (3h): `test/t3-cli-signed-read.test.ts`, `src/t3/read.ts`
- One commit per entry or per group of related ones, its message naming the ids.
- Shared: `keyringStore` (src/t3/secret.ts), used by the CLI's T3 reads, `braid t3` and the board.

## Already decided

- Starts: After 0097 (The board never waits on git or t3) has its early PR (0097/A and 0097/B) in main: the code under test arrives with it.
- The user approved the switch (`ask:security`, lazy-garden-2ap5, 2026-12-22): "A. Yes, build the switch". The approval covers what the request says: one documented setting that gives a scratch setup its own entry or turns T3 off for it; without it nothing changes; the sign-in stays only in the secret store, never in the setting; tests use a stand-in store and a stand-in T3. Anything beyond that is a new `security` question.
- See the parent brief: the triage is settled. An entry that turns out bigger than about half a day, already fixed, or a change to decided behaviour is not fixed here: the report says so with why.
- Tier L: it touches where a secret is looked up. Failure modes, each with a regression test: the switch unset (exactly today's behaviour and entry); the switch set (no read, write or delete of the real entry, no `t3` process, no MCP call); `braid t3 logout` in a scratch home (the real entry stays).
- The token still lives only in the OS secret store, with no file or environment fallback (D123): the environment names the entry or turns T3 off, and never carries a token.
- All tests use a fake keyring module and a fake `t3`. Never touch this machine's real entry, also not to prove the fault.

## Plan

1. `src/t3/switch.ts`: `BRAID_T3`, read in one place. Unset or empty: as today. `off`: no store, no MCP, no `t3`. `own:<name>`: the entry `braid-scratch-<name>`, no `t3`. Anything else counts as `off` and its value is never printed.
2. Each way to T3 asks it: `keyringStore` (every sign-in and MCP client starts there), the `t3` runner, opening `t3code:` links, and the T3 address a sign-in picks by itself. `braid t3 status` and the board say so.
3. `test/t3-switch.test.ts`: a stand-in keyring library for the whole process, a stand-in `t3` and a mock T3; unset, off, mistyped, own entry, and logout under each.
4. `test/t3-cli-signed-read.test.ts`: accept with neither runner nor sign-in given; the same threads over both reads, as snapshots per scope and as what status, next, accept and drop say.
5. Docs: development.md (the recipe), cli.md, board.md, decisions.md. A probe branch on the old code for the red run.

## Out of scope

- Entries not listed above. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] Each listed entry is fixed, or the report says why not and where it goes
  Proof: report.md maps all 4 ids to a commit, or to a reason and a new verdict.
- [x] Each behaviour fix has a test that fails before and passes after, where a test can show it
  Proof: the test names in report.md's Verified section, with the red run on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
