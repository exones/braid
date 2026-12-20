# PM hand-off 2026-12-05T0815Z (finish, then hold)

- Moment: finish-then-hold (the user asked for a reset after the 0133 sprinter finished)
- Thread: 9b3a8157-f696-45de-ac39-f35a4a90cf9b
- Previous hand-off: 2026-12-04T2117Z-sprinter-rename.md
- Change-log labels in the plan run ahead of true UTC (see the previous hand-off); T3 and git times are true.

## The user's standing order (binding)

"Pause the metrics braid when the 0132/A finishes. After that all is finished, pause until I say." So: let the in-flight work finish, launch nothing new, then set the plan `state: held` (hold: the user's words) and wait for the user's go. Sent to 0132's coordinator already.

## Where things stand

- Limit 2 (the user, sleepy-helmet-ub0c A) for 0132 beside 0126's final PR; back to 1 when 0126 merges. Fast lanes (sprinters) run beside the limit.
- Done today: P45 · 0104 Fast fixes and bounded threads (#480 merged by the PM on the user's word, 2b11ec95; installed from main at 2b11ec9; board restarted; skill news sent to the Client A PM, which passed it on). #488 outline 0134 merged by the user.
- Order after the hold: 0132 (rest) → P54 · 0134 Sprinters belong to their programme → 0124 → 0125 → 0130. Held since 2026-12-03, untouched: 0085, 0086, 0088, 0089, 0093.

## In flight

1. P52 · 0132 Metrics (coordinator mcp:launch:9f3a42b6…): fresh session from its slot-hold hand-off; main merged in; the user's addition "measure the communication between agents" in its brief (2e8c7f7b: messages table in A, collection and wake cost in D, metrics in E). 0132/A (tier L) worker running. Told: after A merges into the braid branch, launch nothing, write a hand-off, report "0132/A merged, holding". On that report: `braid pause 0132 --hold "<the user's words>" --thread <PM thread> --by pm`. Its brown-tomato-prk6 is answered.
2. P49 · 0126 braid-experimenter (coordinator mcp:launch:de9ce707…): all strands done; final PR #487 at 947c50f6 (main merged in, docs conflicts kept both); review and CI running. Next: its handover to the PM -> a NEW clean checker (live check: the skill and `experiment` label path; braid launch adds the experimenter line) -> on pass, mark ready to merge and `braid forward <handle> --note "live check passed · merge PR #487 at <head>"`; the user merges. After the merge: install from main, skill news to running coordinators and the Client A PM, limit back to 1. Leftover oowx.
3. P53 · 0133 Live checks in a clean subagent (sprinter, done): #486 at d57a7211 ready to merge; handover snowy-chair-1ceo forwarded to the user (not run live: skill text, the PM read the diff). After the user's merge: install from main (skill change), news to running coordinators; row to done.

## Decisions and facts from this session

- The user: keep using sprinters with the interim manual steps: each sprinter gets a plan row titled "(sprinter)" and its brief a `## Autonomy` PM-run line (without it `braid handover --to pm` fails). The fix is P54 · 0134.
- The user: the valve's item count stays as is; later it triggers moving a long thread to a new thread (ideas akaa, arz2).
- Free/free discussion: keep routing security/data/outward, cross-braid contracts, goal/Completion changes and merges into main to the PM; measure the chatter with 0132 before changing the ask rule.
- Sprinter as its own skill: no, for the next skills diet (idea o838).
- PM decision: 0104's delta review relied on #485's review (cursor quota exhausted; code delta identical, measured).
- `braid ask --option` text: don't prefix "A:" (the CLI adds the letter).
- Client A PM compacted by T3 at 22:41Z; recovered well via a hook (reread SKILL.md and AGENTS.md, not the references).
- Usage (braid limits, 23:38Z): weekly 26%, ok.

## Not in the plan or log

- Inbox ~128 open; a sweep is due (the user's call; raise at the next digest).
- New ideas this session: o838, luud, akaa, arz2, pzue, qvkw, 4epi (both in 0134).
- PR #456 (0117) stays postponed.

## Next (exact)

1. Wait. Coordinators of 0132 and 0126 wake this thread; the board wakes it with the user's answer on snowy-chair-1ceo.
2. On 0132's "A merged, holding": braid pause 0132 --hold. On 0126's handover: clean checker, then forward. On the user's merges (#486, #487): install from main, skill news, rows done.
3. When 0132 is held and 0126 and 0133 are merged (or waiting only on the user): plan `state: held`, `hold: <ISO> pause the metrics braid when 0132/A finishes; after that pause until I say`; braid pause for any braid still marked running; tell the user; wait for go.
