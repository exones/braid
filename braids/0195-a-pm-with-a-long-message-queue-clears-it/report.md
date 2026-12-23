Added item 9, "Clear your queue", to "Running" in `.agents/skills/braid-pm/SKILL.md` (162 words). A PM with more than one message waiting now takes all of them in one turn: each is written to a worklist file and cancelled from the queue at once, then handled from the file, newest state first. It follows the brief as the PM changed it on 2026-12-23 ("Change" in the brief). No code, no other rule changed.

Read against, with no contradiction found: "Running" 1 to 8, "Fast lane", "Answering coordinators", "The digest", "Provider limits", "Hold", "Resuming" and the braid skill's hand-off reference. One clash was avoided inside the new item: the context-reset rule queues the PM's own fresh-session message, which "take them all" would have cancelled.

Docs: none affected. `docs/decisions.md` only if the review asks (brief, "Impact"). The second Completion box is proved by the review, and the third by the PR's CI run at the final head, so both are unticked.

Decisions: the PM's changes of 2026-12-23 (log); mine: the fresh-session message stays queued, and the worklist is `~/.braid/artifacts/<repo>/pm-<slug>/queue.md`.
For later items: none
Needs the user: none

## Impact

- components: the braid-pm skill only.
- client communication: after the merge the PM tells the running PMs.

## Verified

- The change to the skill is one added line: `git diff origin/main...HEAD --stat -- .agents` shows `1 file changed, 1 insertion(+)`.
- Length: `grep '^9\. \*\*Clear' .agents/skills/braid-pm/SKILL.md | wc -w` gives 163, the item number included.
- Records are well formed: `braid check` prints `braids OK`.

## Assumed or not checked

- assumed: CI on Windows and Ubuntu; proven by the PR's run at the final head. No local tests or builds, by the brief.
- assumed: no PM has followed the item live.
- inferred: cancelling a queued message loses its attachments, as the worklist keeps words only; not tried.
- inferred: cancelling a queued board message or delegate result has no other effect; not tried.
