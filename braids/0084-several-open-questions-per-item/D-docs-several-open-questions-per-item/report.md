# 0084/D report

## What changed

The docs and the braid skills now say what 0084 built: a new question never withdraws an open one, several stay open per item, each answered or withdrawn by its handle, and replacing your own is an explicit `braid withdraw`, then `braid ask`.

- **`.agents/skills/braid/SKILL.md`**: "Talking to the user" drops "a new question replaces your open question" (a question replaces none; withdraw by handle to replace it; a wait still replaces your wait on that braid), adds that a dismissed request is asked again only when still needed, saying what changed, and that a request's text and context hold nothing local (they are pushed to the public record branch). "Sweep" step 2 drops "never on an item whose handover request is open (a new question replaces it)", which no longer holds. "Accept and hand over" step 5: the handover runs with `--context-file -`, and one line that `braid accept` refuses while a request waits on the user, other than the coordinator's own handover, and withdraws the coordinator's questions still with the PM.
- **`.agents/skills/braid-pm/SKILL.md`**: `braid forward <handle>` (twice; an id is refused with several open); the PM is woken with the user's answer, Acknowledge or Dismiss of a request it forwarded (the asker is not woken by an Acknowledge); nothing local in a request's text or context.
- **`docs/braids-format.md`**: `braid forward <name>|<id>` with the several-open refusal, `braid withdraw` by id with several open, and `start`/`accept` "close only questions still with the PM, waits and the coordinator's own handover (also one sent to the user)" instead of "the user never saw" (0084/G review at 2ce72a65).
- **`docs/cli.md`**: the same wording fix in `braid start` and `braid accept`.
- **`docs/decisions.md`**: notes on D45 and D96 that, since D121, a question replaces nothing; D127's "never saw" wording fixed; a decision-log line.
- **`docs/board.md`**: read as a whole; one line in "The read over MCP" that the board's messages (wakes, reminders, nudges, pause and resume texts, Merge) still go through `t3 thread send`, signed in or not.
- **`docs/getting-started.md`**: an item can hold several open questions, each with its own name.
- **`docs/roadmap.md`**: a line for braid 0084.

## Why

The user, 2026-11-27: "A coordinator that wants to replace its own question withdraws it explicitly"; the skills still told coordinators the opposite. The dismissed-request line, the accept refusal, the forwarder's wake, `handover --context-file` and the no-local-details rule are the user's and the PM's decisions of 2026-11-28 (0084/C, 0084/G, fuzzy-monkey-vqnk, yellow-lantern-xejq, sleepy-mango-ltec).

## Decisions

- No new decision number: D121 (written by 0084/A) already is the decision for several open questions per item, and it already says it ends D101's "a question replaces a question". Instead D96 (and D45) get a note pointing at D121, so the box "docs/decisions.md has the new decision" holds through D121 and those notes, not a duplicate.
- Sweep step 2's ban on a sweep question beside an open handover is removed rather than reworded: its only reason was the old replacing rule.

## Files checked

| File | Result |
| --- | --- |
| `.agents/skills/braid/SKILL.md` | updated |
| `.agents/skills/braid-pm/SKILL.md` | updated |
| `.agents/skills/braid-worker`, `braid-reviewer`, `braid-researcher`, `braid-idea` skills | unchanged: no request rule (`rg -i "replace\|forward\|handover"`) |
| `.agents/skills/braid/references/autonomy.md` | updated: an open sweep proposal is an open sweep question, not any open request |
| other `.agents/skills/braid/references/*.md`, `assets/*.md` | unchanged: no line relies on the old rule |
| `docs/braids-format.md` | updated |
| `docs/cli.md` | updated (`start`, `accept`); `ask`, `answer`, `withdraw`, `forward`, `handover` rows already current |
| `docs/board.md` | updated (one line); Requests, Wakes, the Questions panel, several open requests, Acknowledge and Dismiss, notifications already current |
| `docs/decisions.md` | updated |
| `docs/getting-started.md` | updated |
| `docs/roadmap.md` | updated |
| `README.md` | unchanged: already names Dismiss, Acknowledge and the phone switch, and states no one-question rule |
| `docs/autonomy.md` | unchanged |
| `docs/development.md`, `docs/npm-distribution.md` | unchanged: nothing about requests |
| CLI help (`src/cli.ts`) | unchanged: `ask`, `answer`, `withdraw`, `forward`, `handover`, `accept` already current |

## Validation

- Pester (`pwsh -NoProfile -File scripts/Test-Pester.ps1`): 25 passed after `npm ci` (a first run before `npm ci` failed 2 install tests for the missing dependencies).
- `npm run verify` on Windows: exit 0, 982 tests, 981 passed, 1 skipped, none failed, about 11 minutes of tests.
- `braid check`: OK.

## Open

For later items: none.
Needs the user: none
