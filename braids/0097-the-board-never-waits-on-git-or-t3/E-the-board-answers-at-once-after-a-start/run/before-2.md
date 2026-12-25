# 0097/E: fixed before the second run

Committed before the workflow is pushed and not changed after. [before.md](before.md) and the first run's [results](results/) stay as they are. The first run met boxes 1 and 2 and missed box 3 (ratio 0.99). The PM then decided that the board replies once the answer is recorded and tells the agent right after. The code changed for all three boxes, so all three are judged again. **There is no third run.**

Everything in before.md holds (sides' data, stand-in and stub delays, runs, order, gates, machine, schedule, actions, readiness, the pass rule's limits, what the run can't show), except what is written here.

## Sides

- A: `fe591352f`, as before.
- B: the strand's head after review, filled into `load.yml` as `SIDE_B` before the push. The workflow is pushed on `tmp/0097-E-load-2`.

## Pass rule

The same limits:

- **Box 1:** for each of `/`, `/api/projects` and `/api/all`, in the first minute and steady, B's p99 over its four starts is at most 1000 ms, every answer is 200, and no answer carries data older than 60 s.
- **Box 2:** every refused answer and refused merge of B (at least 5 of each) is refused within 1000 ms with its expected words.
- **Box 3:** B's median accepted answer (click to reply) is at most half of A's, with at least 5 counted on each side. It can't be decided when B's ratio to A lies within the A/A spread of 0.5.

## Which accepted answer counts

B's reply no longer says the thread was woken: it comes before the send. An accepted answer (reply 200) counts, on both sides alike, only when:

- exactly one send of it arrived, over both ways together: a message that begins `Wake: <name> answered `, in the stub's log (command line) or the stand-in's (MCP);
- that send went the side's way (A the command line, B the stand-in);
- its request has exactly one "answer sent to the asking thread" mark on the record the board wrote, read at the end of the run.

An accepted answer that isn't counted is named in the summary with its sends and marks. Two sends or two marks of one answer go in the report as a finding against "the agent gets the answer exactly once", whatever the boxes say.

As before, box 3 can't be judged if A sent anything over the stand-in or B's counted answers weren't sent over it.

## Reported beside the boxes, no limit

- The record step and the send step (`answer record`, `answer wake`) for both sides. B's reply holds the record step and what runs before the send starts.
- **From the click until the agent is told**, both sides: from the request's start to the send's arrival at the stub (A) or the stand-in (B). Both log at arrival, before their 0.5 s. So that a slower way to the agent is seen.
- **Every answer over 1 s while a send runs after its reply** (B), for each counted answer: the page's requests open between the reply and the end of the send and its mark (from the longest record and send steps of that run, so the window is on the long side).

## Predicted, before the run (inferred, not measured)

- Box 3: B's reply now waits for the record step and the check before the send, about 2.2 s of about 5.8 s in the first run, so a ratio near 0.4 is expected. It is close enough to 0.5 that a slow record write on a loaded runner can miss it.
- From the click until the agent is told: about the same on both sides, as in the first run.
- Boxes 1 and 2: as in the first run. The send now runs after the reply, on the board's loop like before, so no new stall is expected.
