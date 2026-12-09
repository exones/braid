# 0104/E report: skills for the fast lane, the CI wait and the hand-off

## What changed

- **New `.agents/skills/braid/references/fast-lane.md`**, the fix coordinator's reference: when it applies and when not ("not small after all" back to the PM); the steps (optional researcher or explorer, worker and reviewer subagents via `braid launch`, at most 2 fix rounds, then escalate); the CI wait with `braid pr wait <n> --head <reviewed head>`, its tool timeout and what each exit code means; the one ready-to-merge message to the PM (review, CI, "not checked live"), never a merge; a hold or go passed to every child; the record (brief, short report with both evidence sections, surprises-only log), and `braid times` for its timings.
- **`braid-pm`**: a "Fast lane" section (the tier S `fast` story with `braid new` and `braid edit --labels`, `braid launch --role fix`, the cap of 3, the message, `braid forward` and the user's merge). "Context resets": the board starts a coordinator's fresh session when it asked for the hand-off (the PM sends nothing), the PM's own reset also on the valve's ask and before a long wait, and what the PM's hand-off holds. "Wait": hand off before a long wait. "The board's messages": the valve's ask. "Hold": fix coordinators get it too. The opening line and "Replanning" name the fast-lane exception to "the PM writes no brief".
- **`braid`**: the watch rule says a top-level coordinator keeps its PR watches and one that can't watch uses `braid pr wait` with a 25-minute tool timeout, and "Run an item" step 3 points its pending-CI wait at that rule; a long command of its own gets its limit as the shell tool's timeout; the valve's message; the hand-off before a long wait and what it holds; "Launched by a PM": the board-started fresh session, and a fix coordinator follows the reference.
- **`references/handoff.md`**: rows for the size valve (moment `limit`) and a long wait (moment `wait`); what a coordinator's and a PM's hand-off hold; when the board asked, it starts the fresh session itself and no fresh-session request is opened (0104/C's wording).
- **`references/workflow.md`**: the tier table's `S fast` row; "Checks and reports" names `braid pr wait` for a coordinator that can't watch a PR, and a worker waits only when asked.
- **`braid-worker`**: Deliver step 3 and "Don't poll" name `braid pr wait` (with its tool timeout in Deliver), both only when the coordinator asks it to wait.
- **`docs/decisions.md`**: D0104.5, the fast lane.

## Why

0104/A to C built `braid pr wait`, `braid launch --role fix` and the board's size valve; the skills now tell agents when and how to use them. The user's 2026-12-04 rule (hand off before a known long wait) and the tool-timeout lesson from #438's review are in the text.

## Docs

- Updated: `docs/decisions.md` (D0104.5).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md` (A, B, D already added their rows), `docs/board.md` (C wrote "Long threads"), `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: none describes the skill text this changes. 0104/F brings the docs up to date as a whole.

## Open

- Word counts: the reference is 404 words by `Measure-Object -Word` (inline code counts per token), "about 400"; the PM section 142.
- The proof's `rg` pattern says "handover holds"; the skills say "hand-off holds", since a handover in braid is a PR handed to the user. I searched for the skills' spelling.

For later items: (1) `braid launch --role fix` names the reference as `.agents/skills/braid/references/fast-lane.md` in the task; in another project the skills are installed elsewhere, so the task should name it by skill (`the braid skill's references/fast-lane.md`) — a small code change in `src/commands/launch.ts` and its test. (2) The braid's background says the user decided "per-strand resets replaced by the size valve" (funny-planet-rc3e); the hand-off reference still resets at every strand border, as this brief didn't ask to remove it. The coordinator should check with the PM whether 0104/F or a later item drops the strand-border row. (3) Propose a `models.fix` line in `BRAID.md` if the user wants the fix coordinator on another model (0104/B).
Needs the user: none

## Impact

- The braid skills (installed into other projects by `scripts/Install-Skills.ps1`): new reference file and added text; nothing removed. `braid launch --role fix` already names the new file, which now exists.

## Verified

- Reference word count: `Get-Content .agents/skills/braid/references/fast-lane.md | Measure-Object -Word` → `404`.
- PM section word count: the words of `## Fast lane` up to the next heading in `braid-pm/SKILL.md` → `142`.
- `rg -n -o "pr wait|hand-off holds|holds a checkpoint|fresh session starts" .agents/skills`:
  ```
  braid-pm/SKILL.md:70:fresh session starts
  braid-worker/SKILL.md:41:pr wait
  braid-worker/SKILL.md:65:pr wait
  braid/SKILL.md:99:hand-off holds
  braid/SKILL.md:99:fresh session starts
  braid/SKILL.md:102:pr wait
  braid/references/fast-lane.md:19:pr wait
  braid/references/handoff.md:15:hand-off holds
  braid/references/handoff.md:15:fresh session starts
  braid/references/handoff.md:23:fresh session starts
  braid/references/workflow.md:88:pr wait
  ```
- `rg -n -o "long wait|timeout" .agents/skills`: `braid-pm/SKILL.md:70,72` (long wait), `braid/SKILL.md:99` (long wait), `braid/references/handoff.md:11` (long wait); tool timeouts at `braid/SKILL.md:80` (own long command), `:102` (`braid pr wait`), `braid-worker/SKILL.md:65`, `braid/references/fast-lane.md:19`. `braid/SKILL.md:129,196` are the existing `braid wait --timeout 0.25`, a 15-second read.
- Commands and exit codes, from `src/cli.ts` help:
  - `pr wait <number> [--head <sha>] [--timeout <minutes>] … Exit 0 all green, 1 a check failed, 2 no answer …, 3 still running at --timeout (minutes, default 20), 4 the head moved away from --head`
  - `launch <id> --role worker|review|research|fix … fix: a fast-lane fix coordinator for a tier S story labelled fast … needs --thread <the PM's thread> and is refused with a fourth fast-lane fix in flight under it). With --child <thread id> it records the child`; the refusal `no fast-lane item: it must be a story braid labelled kind:story, tier:S and fast` (test/launch.test.ts).
  - `times [<id>] [--since <date>]`; `edit <id> … --labels`; `new <title>`; `braid forward <handle> --note`, `braid clean --yes` (already in the skills).
  - The valve's ask text `From the board: … Write your hand-off now, …` and "The board starts your fresh session once the hand-off is on record, so open no fresh-session request" (src/board/valve.ts).
- Gate: `npm run verify` exit 0: `docs-gate: passed suppressed=0 exclusions=0 frozen=1 text=1756`; `select-tests: no tests, typecheck or build: only docs changed` (0 tests: only Markdown changed).
- The docs gate catches a bad skill text: with `See D131 and docs/cli.md.` appended to the tracked reference, `scripts/Test-DocsGate.ps1` exit 1, `skill names a decision id of this repository in .agents/skills/braid/references/fast-lane.md: D131`; restored, exit 0.

## Assumed or not checked

- inferred: a fix coordinator, as a subagent, can launch its worker and reviewer subagents (measured 2026-12-02 in the braid's background: delegate_task works two levels deep); not run live here.
- not checked: the fast lane end to end against a live PM, T3 and board.
