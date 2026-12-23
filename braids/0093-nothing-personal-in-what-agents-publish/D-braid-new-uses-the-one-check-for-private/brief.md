---
id: '0093/D'
title: "braid new uses the one check for private details"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: []
order: 40
---

## Goal

`main` and this braid have one check for private details, and `braid new` uses it. 0191/A (braid new reserves its number on origin) reached `main` first, with #724, and gave `privateIn` a list of its own form; this braid's `privateIn` returns another. The one that merges second adapts, as agreed with 0191 and the PM.

Expected size: about 60 lines in 6 files, besides the merge.

## Start here

- `src/braids/private-text.ts` on this branch: the one check (`privateIn`, `checkPublicText`, `namesForTest`).
- `src/braids/holds.ts` and `src/commands/edit.ts` (`checkPublicName`) on `origin/main`: 0191/A's form of the check and its use.
- `test/reserve.test.ts` and `test/hold-record.test.ts` on `origin/main`: what 0191/A's tests expect.

## Change

- Merge `origin/main` into this branch. Conflicts: `docs/braids-format.md`, `docs/cli.md`, `src/braids/holds.ts`, `src/cli.ts`. Keep both sides' meaning; in `holds.ts` the check stays in `private-text.ts` only, with no second copy of `privateIn`, `machineNames` or the patterns.
- `src/commands/edit.ts`: `braid new` checks its title and `--slug` through `private-text.ts` before it reserves a number. A slug writes a name with hyphens (`my-pc` for a host `my.pc`), so what 0191/A's version finds in a slug is still found.
- Any other text of the caller that `main` publishes on a record branch since this braid's last merge of `main` (0191, 0195, 0097): searched for with the search in 0093/B's report, and checked if it is free text.
- `docs/braids-format.md`, "Public text": `braid new` is in the list. The other docs and the help text where they say otherwise.
- Shared: `privateIn`, `checkPublicText`, `machineNames`, used by every command and board action that publishes text.

## Already decided

- One check, in `src/braids/private-text.ts`, with the refusal as 0093/B gave it: the field, the words, what to write instead, what didn't happen.
- `~` paths pass (the PM, hungry-feather-cjat), and so does the owner in a GitHub repository address; the board's own writes are never refused.
- 0191/A's behaviour stays apart from the wording of the refusal: a refused `braid new` reserves and creates nothing, on any branch.

## Out of scope

- Skills. The rename of the record branch (0191/B). The leftovers named in the braid's report.

## Failure modes

- A second copy of the check survives the merge, and the two drift apart.
- A name in a slug passes because its dots or spaces became hyphens.
- `braid new` reserves the number before the refusal.
- A change of `main` in a conflicting file is lost in the merge.

## Completion

- [ ] `origin/main` is merged in and nothing of either side is lost
  Proof: report.md names each conflict and how it was solved; CI's full suite passes, `main`'s new tests included.
- [ ] There is one check: `privateIn`, `machineNames` and the patterns exist only in `src/braids/private-text.ts`
  Proof: a search over `src` in report.md.
- [ ] `braid new` refuses a private detail in the title or `--slug`, names the field and the words, and reserves and creates nothing
  Proof: a test per kind with made-up names, one with a name whose dots become hyphens in the slug; the remote's branches don't move; 0191/A's own refusal tests hold, changed only where they quote the wording.
- [ ] No other command that `main` brought publishes the caller's text unchecked
  Proof: report.md gives the search and each new entry point it found.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI's full suite is green on Windows and Ubuntu on the final code
  Proof: the gate's exit code and the CI run in report.md's Verified section; commits after that one change only `braids/`.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
