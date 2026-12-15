## 2026-12-15 22:37Z

Decided: (process) Who starts planning under the new states. The decisions say only the queue starts work and the user queues, but a braid must be planned (a coordinator thread) before it can be queued. Options: planning takes a slot (a Planned braid waiting for its start would hold the slot forever), the PM plans only on the user's word (the line runs dry without prompting), or planning takes no slot and the PM plans the next backlog rows ahead, keeping about `limit` braids Planned or Queued beyond those running. Chose the last: cheap to reverse (skill text), and the digest names Planned braids the user could queue.

## 2026-12-15 22:37Z

Decided: (process) A held or blocked braid at the head of the line. `braid queue --take` takes only the first and doesn't skip a held one (src/commands/queue.ts takeFirst; 0162/C asked the runner to skip it). Options: stop the line behind it, or move the first braid that can start to the front with `braid queue --order` and take it. Chose the second, logged by the PM each time: the held braid keeps its place ahead of the rest, and nothing waits behind a hold. A `--take` that skips held braids itself would be cleaner: For later items. Superseded after the review (PR #587): the queue is the user's, so the PM never reorders it; `--take` skips held and blocked braids itself, strand 0162/H, and the skill says so.

## 2026-12-15 22:37Z

Decided: (scope) scripts/make-braid-fixture.mjs keeps the old status words, though 0162/D named it for F. It is code (out of scope here), its words still read through the mapping, and the measurement scripts compare braid versions on its fixture: an older CLI refuses the new words (0162/A), so moving it would break comparisons against versions before 0162.

## 2026-12-15 22:37Z

Measured: the proof search `rg -n "To Do|In Progress|braid queue <|braid wait <number> --timeout|--to self --done-when" .agents/skills` finds 2 lines, both new text: braid-pm SKILL.md (`braid queue <number> [--at <place>]`, the new queue form) and workflow.md (the older words named as reading as the new ones, for agents meeting older briefs). `braid check --plan` on the template filled with a row and a `queue:` item: plan OK, exit 0; with the queue naming a braid in no row: exit 2, "braid 9997 is in the queue but in no row".

## 2026-12-15 22:47Z

Decided: (process) What the PM's limit counts: started braids, Working and those Held from Working. A held running braid keeps its slot, so a release never finds the programme over its limit; Planned, Queued and Held-from-Queued braids take none. Options: count only Working (a release could push the programme over the limit), or count every coordinator thread (a Planned braid waiting for its start would hold a slot). Cheap to reverse: skill text.
