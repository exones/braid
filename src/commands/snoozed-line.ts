// The line `braid ask`, `braid handover` and `braid forward` print when the request's programme is snoozed (0183/C), so the agent
// needs no message for a request it opens later: it is out of the user's view until then, and no answer.
import { programmeOf } from "../braids/requests.js";
import { untilWords } from "../braids/snooze.js";
import { loadSnoozes, type SnoozesRead } from "../braids/snoozes.js";
import { readPlansSync } from "../board/plans.js";
import { programmeOfRequest } from "../board/snoozed.js";

/** The line `braid ask`, `braid handover` and `braid forward` add for a request on item `id` (`pm/<slug>` too) whose programme is snoozed now; "" when it isn't. */
export function programmeSnoozedLine(root: string, id: string, now: Date = new Date(), snoozes: SnoozesRead = loadSnoozes(root)): string {
  const ahead = [...snoozes.last].filter(([of, e]) => of.startsWith("pm/") && e.until !== null && Date.parse(e.until) > now.getTime());
  // Plans are read only when some programme is snoozed.
  const slug = ahead.length === 0 ? null : (programmeOf(id) ?? programmeOfRequest({ id }, readPlansSync(root)));
  const until = ahead.find(([of]) => of === `pm/${slug ?? ""}`)?.[1].until;
  return slug === null || until == null ? "" : `pm/${slug} is snoozed by the user until ${untilWords(until)}: the board keeps this request out of the user's view until then. It is no answer: end your turn and don't ask again\n`;
}