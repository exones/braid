Added item 9, "Clear your queue", to "Running" in `.agents/skills/braid-pm/SKILL.md` (172 words). A PM with more than one message waiting now takes all of them in one turn: each is added to a worklist file and cancelled from the queue at once, then handled from the file, holds and pauses first. Partly read messages and any that may be the user's stay queued. It follows the brief as the PM changed it on 2026-12-23 ("Change" in the brief). No code, no other rule changed.

Read against, with no contradiction found: "Running" 1 to 8, "Fast lane", "Answering coordinators", "The digest", "Provider limits", "Hold", "Resuming" and the braid skill's hand-off reference. One clash was avoided inside the new item: the context-reset rule queues the PM's own fresh-session message, which "take them all" would have cancelled.

Docs: none affected. `docs/decisions.md` only if the review asks (brief, "Impact"). The second Completion box is proved by the review's comment (https://github.com/exones/braid/pull/729#issuecomment-8007484469), which read the item at df4aec19a; the fix round's edits are within the same line. The third is proven by the PR's CI run at the final head, so it is unticked.

Fix round 1: the review's blocking finding (a cancelled message would lose its attachments) was first addressed by keeping such messages queued. Its three suggestions are taken: add to the worklist, keep handles, heads and links exact, apply holds and pauses first.

Fix round 2: `t3_queue` `list` and `read` return no sign of attachments (the re-check read the tool's code, https://github.com/exones/braid/pull/729#issuecomment-8007699662), so the round 1 rule matched nothing. Now all of the user's messages stay queued, and one that returns later as a turn isn't acted on twice. The growing-queue sentence says "in one line" and "a named sender" again, and the summary goes to the user. The cost: each of the user's messages still takes a turn of its own later.

Fix round 3, allowed by the PM (request jolly-anchor-fp7e): `t3_queue` doesn't show who sent a message either (https://github.com/exones/braid/pull/729#issuecomment-8007845944), so a message of the user's that reads like an agent's could have been cancelled. Now any message that may be the user's stays queued.

Decisions: the PM's changes of 2026-12-23 (log); mine: the fresh-session message stays queued, and the worklist is `~/.braid/artifacts/<repo>/pm-<slug>/queue.md`.
For later items: none
Needs the user: `process: the braid-pm skill gets a rule under which a PM cancels its own queued messages (never one that may be the user's); the user merges this PR, and the brief's length limit moved from about 130 to about 160 words on the PM's decision.`

## Impact

- components: the braid-pm skill only.
- client communication: after the merge the PM tells the running PMs.

## Verified

- The change to the skill is one added line: `git diff origin/main...HEAD --stat -- .agents` shows `1 file changed, 1 insertion(+)`.
- Length: `grep '^9\. \*\*Clear' .agents/skills/braid-pm/SKILL.md | wc -w` gives 173, the item number included.
- Records are well formed: `braid check` prints `braids OK`.

## Assumed or not checked

- assumed: CI on Windows and Ubuntu; proven by the PR's run at the final head. No local tests or builds, by the brief.
- assumed: no PM has followed the item live.
- inferred: the PM judges from a message's words whether it may be the user's, as `t3_queue` shows no sender; not tried live.
- Accepted limit: another sender's attachment can't be detected either, and would be lost on cancel.
- assumed: a message left queued arrives later as a turn of its own with its attachments; not tried.
- inferred: cancelling a queued board message or delegate result has no other effect; not tried.
