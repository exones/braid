---
id: '0093/B'
title: "Public record text is refused when it names private details"
status: Planned
labels: ["kind:story", "tier:L", "ask:security"]
dependencies: ['0093/A']
order: 20
---

## Goal

Text that a `braid` command publishes on a record branch (`braid-requests`, `braid-inbox`, the notes a command writes to `pm/<slug>`) is refused before anything is written when it names a local path, this machine's user or host name, a Tailscale name or an IP address, as `braid hold` already does. Agents have let such details slip when checking by eye, and those branches are public. The refusal names the words it found and says how to put it instead, and an answer the user typed is never lost by it.

Source: the user's idea 2026-11-29-bii6, added to this braid on 2026-12-22 (request silly-river-5s8y).

Expected size: about 200 lines in 8 files, half of them tests.

## Start here

- `src/braids/holds.ts`: `machineNames`, `privateIn`, `checkHoldText`, `HoldTextError` (0162/C), the check to reuse; `src/braids/cleanup-request.ts`: `scrub` and `localPrefixes` under it.
- `src/commands/moves.ts`: the `--why` of `drop` and `backlog`, today a weaker check (`scrub` only).
- `src/commands/requests.ts`: `askCommand`, `handoverCommand`, `forwardCommand`, `answerCommand`, `boardAnswer`, `withdrawCommand`, `etaCommand`; `src/commands/inbox.ts` (`noteCommand`) and `src/commands/sweep.ts` (`--why`).
- `src/commands/board.ts` (the `answer` action) and the page code that sends it: what the page does with the typed text when an action is refused.
- `test/hold-record.test.ts`: how the hold check is tested with given names.

## Change

- One shared check, moved out of `holds.ts` if that is cleaner, that returns what it found: the kind and the words themselves. `braid hold`, `drop` and `backlog` use it too, so there is one rule and one wording.
- Every command whose free text goes to a public record branch calls it at the point where the text enters, before anything is written: `ask` (text, options, context, done-when), `handover` (context), `forward --note`, `answer` (text, `--reason`), `withdraw --why`, `eta`, `wait`, `note`, the inbox's `--why`, and any other the worker finds. The list, with the search that found it, goes in report.md.
- The refusal, on stderr or in the page: which field, each word found, what to write instead (for example "the PC", "a phone", "the user", a path relative to the repository), and that nothing was recorded.
- The board: when the user's typed answer is refused, the text stays in its box with the refusal beside it, so they can change the words and send again.
- The docs, where the check is described: it knows only this machine's names, so other people's names, client names and other machines' bare names pass; a passed check is no promise that the text is clean.
- `.agents/skills/braid-reviewer/SKILL.md`, "Private data" (from the review of 0093/A): what blocks is what the PR adds, not the lines it removes, so a cleanup PR passes; commit messages are checked too. A few words, no new line.
- The three skills say the same (from the live check of 0093/A): the reviewer's list is the rule and names home paths only, so the braid skill's "the same goes for everything" is reworded to that list, not to every local path. One short sentence in the reviewer skill's "Private data" says what to do once a leak is found: a fix leaves the value in the branch's commits, so tell the user before the merge.
- `test/banned-words.test.ts` (from the same check): the home path check also finds URL-encoded paths and folder names joined with dashes (`C--Users-<name>`), each with a planted case under a made-up name. The comment above `HOME_NAMES`, and D0093.1 in `docs/decisions.md`, say only what the list is for.
- Shared: `privateIn` and `checkHoldText`, used by every hold path; the request write, used by the board's own records.

## Already decided

- The PM's own requests go through the check too.
- Reuse the hold's check; no new kinds of data (emails, other people's names, client names, other machines' bare names).
- The check sits where a person's or agent's text enters, not in the record write: records the board writes by itself, and marks on existing records, are never refused.
- A lone option letter is never refused: its text is already on the record.
- Existing records still load, close and forward, whatever they hold.
- 0191/A (braid new reserves its number on origin, on `braid/0191-braid-numbers-never-clash-and-the-record`) runs the title and `--slug` of `braid new` through `privateIn`, and needs the words it found too. It is one more text entry point of this check. Whichever strand merges second takes the other's version and moves that caller along; 0191 also renames the record branch to `braid-records`.
- A name next to a hyphen (`fix-<name>-path`) passes today, because the pattern excludes `-` on both sides. It is refused from here on, if the run over the existing records shows no false hit from it; otherwise the rule stays and report.md says so, by count.
- 0097/C (braid ask and the request writes start fewer git processes) changed `src/commands/requests.ts` and `src/braids/requests.ts`. It is in `main` since #693 (36e900674), and this strand's branch holds it. This strand adds no git process to a request write. 0190/D and 0187/C also touch command files. 0097/E edits the git calls inside the request writes too and may come later: whichever of 0097/E and this strand merges second takes `main` in.
- Build order (the PM, 2026-12-23): four pieces of work touch `src/commands/requests.ts`, and 0194/B (Changed and late answers) goes first there, by an early PR into `main`. So: first the check as its own module with its tests; then the wiring into the other commands; last, and small, the wiring in `src/commands/requests.ts` and `src/braids/requests.ts`, after taking in `main` with 0194/B. If 0194/B isn't in `main` by then, push what is done, end the run and say so; the coordinator tells the PM.

## Out of scope

- Cleaning what the record branches already hold.
- `braid log`, `report` and `brief`: they write files of a PR, which 0093/A's reviewer rule covers.
- Changing what counts as private, except the hyphen rule under Already decided and to end a false refusal the proof below finds.

## Failure modes

- A refusal loses what the user typed: the page test covers it.
- Ordinary text is refused (a version number read as an IP address, the public GitHub owner name, `~/.braid/`): the run over the existing records shows it.
- A board's own record is refused and the board stops telling agents: the tests cover a board write whose text holds a path.

## Plan

1. `src/braids/private-text.ts`: the one check (`privateIn` gives kinds and words, `checkPublicText` refuses fields), moved out of `holds.ts`; `pathsIn` beside `scrub` finds what `scrub` would take out. Run it over every record, fix false hits.
2. Wire it in: hold, drop, `wait --for pm`, note, inbox drop, `accept --review`, the board's answer action; the page keeps a refused answer in its box. Skills, docs, home path test.
3. After 0194/B is in `main`: `ask`, `handover`, `forward`, `answer`, `withdraw`, `eta` and the waits that go through `ask`, in `src/commands/requests.ts`, with a test per command, and their names in the docs.

## Completion

- [x] Every command that publishes free text on a record branch refuses a local path, this machine's user or host name, a Tailscale name and an IP address, and writes nothing
  Proof: a test per command with made-up names for each kind, which fails on `main` and passes here, and checks that the record branch's tip didn't move; report.md lists every text entry point with the search that found them.
- [x] The refusal names the field and the words it found, and says what to write instead
  Proof: the tests check the message holds the planted words and the advice.
- [x] An answer the user typed on the board is never lost by a refusal
  Proof: a page test types an answer with a planted name and sends it: the text is still in the box, the refusal is shown, nothing was recorded, and the edited text then records.
- [x] Ordinary text passes, and records already written still work
  Proof: the check run over the text of every request and inbox entry on the record branches today, with each refusal judged a true or false hit; report.md lists them by kind and count only, never the words themselves; a false hit is fixed or named as accepted. A test closes and forwards an old record that holds a planted path.
- [x] A request write starts no more git processes than before
  Proof: 0097/C's process count test passes unchanged.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; the doc that describes the check names its limit (only this machine's names).
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI jobs of the code commit 67266354 (run 51432443781), with their test counts in report.md's Verified section; the commits after it change only `braids/`.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
