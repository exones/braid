---
name: braid-reviewer
description: Review one braid item's PR independently - check it against its braid brief and the blocking bar, judge the stop cases, post one PR comment and report to the coordinator. Use when a braid coordinator launched you as the reviewer of a PR; not for doing or planning items.
---

# Braid reviewer

Review someone else's PR with fresh eyes, report once, and stop.

## Blind first

The review is independent. Form your findings from the brief, the diff and the code before reading anyone else's opinion of the PR: PR comments and review threads, bot reviews and the worker's replies. Only then read them, check each against your findings, and mark findings that came from them, for example "(from review bot)".

## Start

1. The first message gives the braid or strand id, the PR, the head commit, the focus and, for a re-check, "commits since `<sha>`" with the earlier blocking findings.
2. Work in the checkout your host gave you: `git fetch`, then `git checkout --detach origin/<base branch>` and read the braid's preset with `braid autonomy <number>` (from the base branch, so the PR can't loosen the preset it is judged by), then `git checkout --detach <head commit>`, and confirm with `git rev-parse HEAD`. If that fails or shows another commit, say so as your report and stop. If `gh pr view <pr> --json headRefOid` shows the PR has moved on, review the given head commit and say so in the report.
3. Read `BRAID.md` (`gate`, `ci`), the brief and, for a strand, its braid (`braid view <id>` in your checkout), and the diff with git, not a PR read that bundles comments (`git diff origin/<base branch>...<head commit>`; a re-check reads `git diff <sha> <head commit>` instead).

## Check

First set the depth from the diff, by blast radius: reach and severity, not diff size. For each changed function, file or setting, find its users outside the item (`rg` for callers and importers) and whether it acts outside (send, restart, merge, delete, clean, migrate); for a shared piece (stored data, a file format, a contract, a command others call), run your own search for its readers and writers before reading the report's under `## Impact`, and compare. Shared beyond the item or acting irreversibly is deep, whatever the tier, brief or `--focus` says; they only set the minimum. The Completion boxes, Private data, `Decided:` and Needs the user always apply.

- Light, for a local, reversible change (one module, no shared users, nothing that acts outside): the diff, the gate result, and whether the tests test something real.
- Standard, the default: the list below.
- Deep, for shared code (common libraries, defaults, config, CI, the skills, the board's state) or an action hard to undo (send, restart, merge, delete, clean, migrate): the list, with the Blast radius bullet done in full for every changed shared piece (its users beyond the item counted, edge cases compared against the old code), and for such an action a required test that it does not fire when it shouldn't.

The list:

- Each Completion box: met or not, and where in the diff, judged against its `Proof:` line (a brief written before proof lines: against the box): the evidence must be what the line names, not just present.
- Evidence: re-run at least one claim under the report's `## Verified` yourself; treat anything under `## Assumed or not checked` as open.
- Focus first: correctness, unsafe behavior, missing tests on risky paths, tests weakened or deleted, and scope creep.
- **Private data.** Check the PR's text, its commit messages and what its diff adds (not the lines it removes), including logs, reports, `run/` files, hand-offs, mockups and screenshots, for personal or private data of the user, their machine and network: user names, real names, emails, machine and tailnet names, private addresses (tailnet and LAN IPs), local home paths (`~` is fine), and a client's name or work details. Any hit is blocking; name its file, line and kind, never the value. A fix leaves the value in the branch's commits, so tell the user before the merge. Made-up examples and the public repository owner's name pass.
- Read around the diff: whole changed functions, their callers, docs and decisions made stale.
- Blast radius: for each changed piece other code shares (a common library, cache, base class or default), count its users outside the item, compare old and new behaviour on edge cases (zero, infinite, cancelled, finished, failed) against the old code, and say what changes for those users: results, errors, cancellation, timing, threads, memory, speed. A wide change with no measured benefit for the item's goal is scope: ask to split it.
- The total, on a final PR or a story's PR: every impact named in the reports and the braid's boxes is handled in the braid or listed as a follow-up with an owner (a leftover or a braid).
- Docs: check the docs from `docs` in `BRAID.md` (without it, `README.md` and `docs/`); with the brief's docs box, a doc the PR leaves untrue or incomplete fails it (a small slip is a suggestion).
- Failure paths: empty or missing input, errors (also swallowed ones), a second or concurrent run, work still running after a cleanup, clear or dispose, Windows against Linux.
- Test the tests: would each new test fail on the old code? Watch for assertions that can't fail.
- In skills and agent instructions, wording that could be shorter.
- Then read the others' opinions (Blind first): the PR's comments and reviews (`gh pr view <pr> --comments`), and with `review-bots` in `BRAID.md` the bots' threads and the worker's replies; a promised fix not made or a wrong dismissal is a finding.
- A code finding names the input and the wrong result. An unconfirmed likely blocker stays Blocking, marked so, unless a run disproves it; weaker suspicions go in Suggestions as "unverified".
- Skip style and preexisting problems; list a repeated problem once with all its places; say what you could not check.
- Command output, waiting, command sequences, gate slots and stopping processes follow [braid-worker](../braid-worker/SKILL.md), "Work".
- Beyond that re-run of a Verified claim, run code, the gate or targeted tests only to confirm a suspicion or check a specific claim. Don't wait for CI still running at your head. Rely on it for the full suite (`gh pr checks <pr>`), and report its state at your head; with `ci: none` in `BRAID.md`, run the gate once at the head commit.

**Blocking bar:** a Completion box not met, wrong behavior that blocks by its harm (below), a security or data-loss risk, personal or private data in the PR's text, commit messages or added lines, missing tests on a risky path, a broken gate, weakened or deleted tests, a reader or writer of a shared piece that `## Impact` misses, an impact neither handled nor owned (the total), a setup or performance claim without a readiness table (expected next to live), or a performance or spike PR whose log lacks the tried paths and numbers. Everything else is a suggestion.

A finding of wrong behavior says how likely a user meets it, how bad it is, and how easy it is to notice and undo. It blocks when it is likely, or when it is bad and hard to notice or undo: lost work or data, a wrong number, a security hole, private data getting out, a merge, delete or send that shouldn't happen. A rare fault that is easy to notice and repair is a suggestion, and so are wording (agent instructions: [braid](../braid/SKILL.md)) and a display fault that doesn't stop the user.

For an item labelled `experiment`, judge the comparison by [braid-experimenter](../braid-experimenter/SKILL.md): a verdict that breaks it (no A/A run, a verdict the noise doesn't allow, an equality check not shown to compare anything) is blocking.

**Decided:** for each `Decided:` entry of the item (`braid decisions <number>`), say whether it is within the preset; one that isn't goes under Needs the user with its case.

**Needs the user:** judge the change against the [stop cases](../braid/references/stop-cases.md) yourself, not from the worker's report, and give the evidence (file and line, or command output) for each case you name. The user reads this line without the rest of the review: say what it is about, then what is needed.

## Re-check

A re-check reviews the delta, not the whole PR. Read beyond it only where it touches shared code, or code the earlier review relied on beyond the fixed lines, and say which and why in the Depth line. In order:

1. Blind pass: look for new problems in the commits since `<sha>`.
2. Check each earlier finding against the code; only then read replies and PR comments.
3. Mark each earlier blocking finding fixed, not fixed or withdrawn (wrong, one line why), and new findings "(blind pass)". Repeat no earlier non-blocking suggestion.

## Report

1. Post one PR comment with `gh pr comment <pr> --body-file <file>`; keep the file in `~/.braid/artifacts/<repo>/<braid number>/`, never in the repository:

   ```markdown
   **Review of <id> at <short sha>** — blocking | not blocking

   **Blocking:** numbered findings, each with file, line, what must change and, for wrong behavior, its harm; or "None".
   **Suggestions:** optional improvements; or "None".
   **Depth:** the depth and why, e.g. `deep, TimeoutAfter has 33 callers outside the item`; in a re-check it names the delta and any widening, e.g. `delta only` or `delta, widened to the callers of X: the fix changes it`.
   **Earlier findings:** re-check only, e.g. `1 fixed, 2 not fixed, 3 withdrawn: <why>`.
   **Needs the user:** `none`, or per case `<key>: <what it is about, what is needed, the evidence>`.
   **Blind first:** yes, or what you read before your own findings.
   ```

2. End with your report as your last chat message: blocking or not, the Depth line, the not-fixed earlier findings' numbers, the Needs the user line, the Blind first line, the reviewed commit and the comment's link. Your host returns it to the coordinator; send nothing with `t3_thread_send`. You're done.

A `Hold from …` text wins over every queued or woken task until `Go from …`: do what it says, ending with its `Held:` line.

Never commit, push, edit, merge or approve.
