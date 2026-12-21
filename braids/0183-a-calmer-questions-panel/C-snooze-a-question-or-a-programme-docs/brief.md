---
id: '0183/C'
title: "Snooze a question or a programme; docs and the PM skill"
status: Planned
labels: ["kind:story", "tier:L", "ui", "ask:data", "ask:process"]
dependencies: ['0183/B']
order: 30
---

## Goal

The user snoozes a question or a whole programme until a day they choose, on the desktop or the phone. Until then it is quiet everywhere, and it comes back by itself. This strand also brings the whole braid's docs and the braid-pm skill up to date.

Expected size: about 900 lines in 18 files, tests and docs included.

## Start here

- The parent brief `../brief.md`, decisions 1, 11 to 16 and 19, and the approved mockups in `../A-mockups-a-calmer-questions-panel/`.
- `../B-the-panel-on-the-left-with-only-the/report.md`: the names B introduced for what a request is about and whether it is active.
- `src/braids/holdrecord.ts`: the pattern for a file on `braid-requests` whose events are only added; `src/braids/gitbranch.ts` and `REQUESTS` in `src/braids/requests.ts` (its `folders` and `merge`).
- `src/board/wake.ts`, `src/board/notices.ts`: how an answer reaches its thread, once, and is recorded as sent.
- `src/board/pm.ts` (`routeOf`), `src/board/remind.ts`, `src/board/nudge.ts`, `src/board/long.ts`, `src/board/programme.ts` (`runs`, the stall): what must stop, and the slot.
- `src/board/model.ts` (`asksOf`, `headline`, the waits badge), `src/notify/message.ts`.
- How the board's `answer` action is served and guarded, also over Tailscale (`docs/board.md`, "Answer from the board").

## Change

- A new module for the snooze record: `snoozes/<code>.json` for a question, `snoozes/pm-<slug>.json` for a programme. Each event has its time, who, and until when, or null for "brought back". One function answers "snoozed until when" for a request; every reader uses it.
- `braid snooze <handle>|pm/<slug> --until <date|time|2d>` and `--lift`, for when the user says it in chat. The board's action does the same for the page, desktop and phone.
- The board: a snoozed question leaves the list, all counts, the programme's needs and the pushes. Its card shows the lane it would have without it, with the badge. Its braid takes no slot while nothing of it runs (parent decision 19).
- The asking thread gets one message per snooze: `<handle> snoozed by the user until <day and time>. This is no answer: don't act on it and don't ask again. End your turn; the board shows it to the user again then.` The PM gets it too when it forwarded the question. A programme's snooze is told once to the PM and once to each thread with a question open. Nothing is sent when a snooze ends or is lifted.
- `braid ask`, `braid handover` and `braid forward` say in their output when the programme is snoozed and until when.
- Reminders, nudges, stall marks and escalations that come from a snoozed question stop. A snoozed T3 approval also stops its thread's long-turn mark and push, and sends the thread nothing.
- `web/src/`: the snooze menu on a question and on a programme card, the Snoozed group with "Bring back", the badges, the phone's sheet.
- `src/board/demo.ts`: a snoozed question, merge request, T3 approval and programme.
- Docs of the whole braid, read from its first strand: `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0183.n), `docs/roadmap.md`, `README.md`, `docs/getting-started.md`, the CLI's help. New screenshots of the panel replace the ones that show it on the right.
- `.agents/skills/braid-pm/SKILL.md`, "Your own question", only this. The words

  > `braid ask pm/<slug> "<text>" --thread <your thread id> --context-file -` about the whole programme, or `braid ask <number> "<text>" --by pm --thread <your thread id> --context-file -` about one braid.

  become

  > `braid ask <number>|<number>/<letter> "<text>" --by pm --thread <your thread id> --context-file -` about one braid or strand, or `braid ask pm/<slug> "<text>" --thread <your thread id> --context-file -` about the whole programme, with `--about <row>` when it is about a plan row that has no braid yet. A number only in the text links nothing: the user can't filter by it, and it doesn't fold away while that braid is held or queued. Add `--before-start` when the braid can't start without the answer; it then stays visible.

- Shared: the `braid-requests` branch and its writer, used by requests, holds and the lifecycle, and by older installed braids.

## Already decided

- Everything under the parent's "Already decided", and the user's verdicts in 0183/A's log.
- The user agreed to the skill's behaviour; the user merges the PR that brings it into `main`, whatever the programme's autonomy says.
- Whether a snooze is over is told from the clock at each read; nothing has to run at that moment.
- A snooze is the user's alone. An agent records one only when the user said so.
- Dates are sent and stored as ISO times. A past time, or one over a year away, is refused.

**Failure modes to cover**, each with a regression test:

- An unreadable snooze file, or one from a newer version: the question is shown.
- Two devices snooze, or one snoozes and one lifts, offline: both events are kept and the newest one counts.
- An older braid writes to `braid-requests` afterwards: the `snoozes/` files are still there.
- The question is answered, withdrawn or its PR merges while snoozed: it closes as usual, and nothing comes back.
- The message to the asker fails or the board restarts in between: it is sent again, and never twice.
- The snooze ends while the board is off: the question is back, and pushed once, at the next refresh.
- A snoozed programme gets a new question, a forward, an escalation and a T3 approval: all are snoozed.
- A question brought back out of a snoozed programme stays visible until the programme is snoozed anew.
- A PM idle because all its questions are snoozed is not nudged and doesn't read as stalled.

## Out of scope

- Snoozing a braid as a whole, repeating snoozes, and snoozing by an agent's own choice.
- Any skill text beyond the one paragraph above.

## Completion

- [ ] A question and a programme can be snoozed to tomorrow, 3 days, next week or a picked date, and brought back, from the desktop, the phone and the CLI
  Proof: action and CLI tests, with the dates computed over a weekend and a clock change; desktop and phone screenshots of the demo board.
- [ ] While snoozed it is in no list, count, card need or push, and takes no slot; at its time it is back everywhere, with one push
  Proof: one test that moves the clock over the end and checks every reader (panel, rail, phone tab, chips, needs, slots, pushes); removing the snooze check from any one reader fails it.
- [ ] Two devices agree
  Proof: a run with two boards on two clones of one test repository, never the user's own: a snooze and a lift on one show on the other after its refresh; the log holds both readings.
- [ ] The asker is told once, in the words above, and reminders, nudges, stalls and escalations stop until the date
  Proof: wake, remind, nudge and programme tests with a fake T3 that counts sends, over a failed send and a restart.
- [ ] Each failure mode above has its regression test
  Proof: report.md maps each to its test's name.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue, from its first strand on, are updated as a whole
  Proof: report.md lists each doc checked as updated or unchanged; a search for "right of the lanes", "624" and "1600" in the current docs finds only history.
- [ ] The braid-pm skill holds the text above and nothing else in the skills changed
  Proof: the diff of `.agents/skills/` in report.md.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
