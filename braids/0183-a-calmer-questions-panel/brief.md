---
id: '0183'
title: "A calmer Questions panel"
status: Working
labels: ["kind:story", "tier:L", "ui"]
dependencies: []
related: ['0082', '0166', '0086', '0180', '0182', '0096']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P82. The board's Questions panel shows only what the user should look at now, and leaves room for the lanes. Questions the user has put off, and questions of braids that aren't running, fold away and come back by themselves.

## Plan

| Strand | What | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0183/A | Mockups on test data: the panel on the left, its narrow widths, the folded groups, the snooze menu, the phone's snooze. The worker stops there until the user approves | task, S, ui | none |
| 0183/B | The panel on the left with a dragged width; the Not active group; a request says what it is about; "stops" only when true | story, L (a record field), ui | A |
| 0183/C | Snooze for a question or a programme, on every device; then the docs of the whole braid and the braid-pm skill's text | story, L (a new record, edits a skill), ui | B |

No separate docs strand: C is last and brings the docs up to date as a whole, as in 0180 (each extra code PR costs about 25 minutes of Windows CI). A's PR holds only files under `braids/`, so its CI is the light check. B and C are two strands because each changes what `braid-requests` holds and needs its own tier L review.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Already decided

**The user, binding** (2026-12-21; the PM's proposal tall-acorn-yebg, answer A: "1. ok. also those snoozed should be hidden under some collapsed (which I could still open if I wanted to)", 2 ok, 3 ok, 4 ok). The user's words: "I have some braids on hold / queued but their questions I guess are still visible and are always taking the space"; "some questions sometimes I'd like to be able to snooze until some time (e.g. next week, +1d etc.) bcs now I'm not actively involved with this and have no human tokens"; "i'd like to move questions panel to the left (next to programme manager) and be with adjustable width"; "all of them are eventually related to braids. don't we have information in requests on which programme / braid / strand is it in relation to? I understand that some can be purely PM, but many are reformulated braid requests".

1. Snooze one question or a whole programme: tomorrow, 3 days, next week, or a picked date. Until then it is out of the list, the counts, the cards and the phone pushes, and comes back by itself. Snoozed ones sit in a collapsed group the user can open, to look or to bring one back. The asking agent is told it is snoozed until then, which is no answer: reminders, nudges and escalations stop, and work that needs the answer waits. PC and phone show the same.
2. Questions of held (their own hold, their programme's, or Hold all), queued and not started braids go to a folded "Not active" group at the bottom, out of the count, and come back by themselves when the braid runs. A question the braid can't start without (its plan's approval, for example) stays visible.
3. The panel sits on the left: programmes, questions, lanes. The user drags its edge to set the width, remembered in the browser. The phone view stays as it is.
4. "stops programme" and "stops braid" only when that is true.
5. A request says which braid, strand or plan row it is about, also when a PM asks. Rules 1, 2 and the panel's braid filter then work on PM requests too. A purely PM question stays the programme's.

**Decided at planning** (the coordinator; each may change at the plan's review). What the code does today was read at 202ee729d, not run.

6. **What a request is about.** `braid ask pm/<slug>` gets `--about <number>|<number>/<letter>|<row>`, stored as the optional field `about` of the request's file. A plan row resolves to its braid at each read, once it has one. One value: a question about several braids is the programme's. The existing `braid ask <number> --by pm` already names its braid and stays as it is. Without `--about` the command opens the request and prints one line; when the text names exactly one braid or row, the line suggests that `--about`.
7. **Nothing is read from the text.** The board never guesses a braid from a request's words. An open request without `about` stays the programme's own and visible. Measured on 2026-12-21: this project's record has 2 open requests, so nothing here needs migrating. An older braid ignores the field; when it rewrites such a file it drops it, and the question reads as the programme's own again: shown, never hidden.
8. **Not active, exactly.** It applies to the braid a request belongs to or is about. The braid is held, in the Queued lane, or never started. A braid paused for a usage limit is not in it: its question stays with the ⏸ mark, as today. These stay visible:
   - a plan request (`--kind plan`);
   - a request asked with the new flag `--before-start`, for anything else the braid can't start without;
   - a coordinator's own question on a braid that never started and is neither held nor queued, since it is still planning it;
   - a T3 approval, since a live agent sits on it;
   - any request whose braid the board doesn't know.
9. **Cards keep their lanes for Not active.** 0180 decided that Needs You cards of a held programme stay and can be answered. That holds; only the panel, its count, the programme's count chip and the phone pushes leave such a question out. A braid card's own chip still counts it, and its click opens the panel filtered to the braid with the group unfolded. The push goes out when the question comes back.
10. **True "stops".** "stops braid": the braid is active, nothing of it runs, and every item it still has waits on this request. "can't start": a plan or `--before-start` request of a braid that never started. "stops programme": a programme's question that isn't an FYI, while no braid of the programme runs and none in its line can start. Otherwise the badge says what the request blocks, or is absent. The urgency ranks follow the same facts.
11. **Where a snooze is stored.** On `braid-requests`, in a new folder `snoozes/`: one file per question or programme, events only added, like the holds. Every device reads it after a fetch. An older braid doesn't read the folder and shows the question. A new event kind inside the request's own file is rejected: read, `parseRecord` drops the whole request on an event it doesn't know, so an older board would lose the question.
12. **Times.** Tomorrow, 3 days and next week mean 09:00 local time on that day, next week being the next Monday. A picked date can have a time. When it ends, the question is back in the list marked "back from snooze", at the top of its group, and is pushed once.
13. **A snoozed programme** covers its own questions, its braids' and the ones opened later, until the date. `braid ask` and `braid forward` say so in their output, so the agent needs no message for a later one. Bringing back one question lifts it alone. When both a question and its programme are snoozed, the later date counts.
14. **A snoozed merge request** stays open: nothing is merged, and it closes as today when its PR is merged, closed or gets a new head. **A snoozed T3 approval** leaves its agent sitting in T3, so the menu says so before the click, and the thread's long-turn mark and push stop until the date. It gets no message, since it can't read one.
15. **The card of a snoozed question** shows the lane it would have without the question, with a badge such as "question snoozed until Mon 28 Dec".
16. **Snoozed and Not active** at once: Snoozed. When the snooze ends while the braid still isn't active, the question goes to Not active.
17. **Widths.** The 1600 px rule goes. Each lane keeps a minimum width (160 px to start from; the mockups settle it) and the lanes scroll sideways when they don't fit. The programmes panel and the Questions panel stay open together when both and the lanes' minimum fit the window; otherwise opening one folds the other, as today. The width is kept in local storage, like the panels' other choices. Below about 440 px a row takes two lines, so its question stays readable.

**Decided by the user with the plan** (2026-12-21, proud-panda-2unz: "A: approve as recommended, including both open points"):

18. A held programme's purely PM questions go to Not active too, except a plan or `--before-start` one. The user's rule 2 names braids only.
19. A braid whose next step waits on a snoozed question takes no slot in its programme, so other work can start. Today a braid waiting on the user keeps its slot.

**Leftovers:** all five are taken. `2026-12-21-t9k6` (narrow lanes), `2026-12-15-d1u8` (the next request opens in a collapsed group), `2026-12-15-zlyc` (two project filters) and `2026-12-15-0v6n` (who asked, read from free text) are in the code B changes, and folded groups make `d1u8` worse if left. `2026-11-27-gxg6` too, for its rank and its missing test; its automated test of the page's send path is refused, since nothing here changes sending. The idea `2026-11-29-clzb` (forwarded requests of held braids) is overtaken: read, `routeOf` already shows them, marked held, and rule 2 now folds them into Not active. The user may drop it.

**Related braids:**

- Related to 0082 (The Questions panel, Done) and 0166 (Compact requests and a Questions panel you can group and filter, Done): the panel and its grouping, filters and address stay; the place, width and folded groups are new.
- Related to 0086 (Held, Done), 0180 (A programme hold is one switch, Done) and 0182 (Old hold records no longer stop running braids, Done): who is held is read only through their one reader of holds (`src/braids/holds.ts`); nothing about holds changes.
- Related to 0096 (Question groups, Backlog on `main`): it will put several questions in one card of this panel; it starts after this braid.
- 0093 (Nothing personal in what agents publish) and 0176 (Codex's new default model and shared allowance), both Planned: no shared code in their briefs. 0093 edits other skills than C does.

## Out of scope

- Answering, asking and forwarding requests beyond the two new flags; question groups (0096).
- The lanes' states and their headings, holds, the order of the line.
- The phone view beyond snooze and the two folded groups.
- Snoozing a braid as a whole (only a question or a programme), and repeating snoozes.

## Completion

- [x] The panel is left of the lanes with a width the user drags and finds again after a reload; no lane is narrower than the approved minimum at 1280, 1400, 1600 and 1920 px
  Proof: 0183/B's measured lane and panel widths at the four window widths on the demo board, with its screenshots; the same measurement on `main` is the known bad case (lanes of about 100 px at 1400 px, per the leftover).
- [x] Questions of held, queued and not started braids are folded under Not active and out of the count, and return when the braid runs; the ones it can't start without stay
  Proof: 0183/B's tests, one case per line of decision 8, and a demo-board run where releasing a hold brings a question back.
- [x] A PM's question names its braid, strand or row, and the filter, the badge and the folding follow it; "stops" shows only when true
  Proof: 0183/B's tests on PM requests with and without `about`, and on a programme with and without a running braid.
- [x] A question or programme can be snoozed from the desktop and the phone; it leaves the list, counts, cards and pushes everywhere, returns by itself, and its asker is told once
  Proof: 0183/C's tests, and a run with two boards on two clones of one test repository: a snooze on one shows on the other after its refresh.
- [x] Docs from BRAID.md `docs` are true for the whole braid, and the braid-pm skill names the new flags
  Proof: 0183/C's report lists each doc checked as updated or unchanged, and shows the skill's diff.
