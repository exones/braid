// The server's facts for the Working lane's order and counts (0135/N): for each Working card the start and the strands left that the
// pace's order reads (the same `rankOf` as the board's marks), and whether an agent or a run works on it now.
import { withStatuses, type Lifecycle } from "../braids/lifecycle.js";
import type { ReviewRecord } from "../braids/reviews.js";
import type { Braid } from "../braids/store.js";
import { rankOf } from "../pace/taken.js";
import type { Github } from "./github.js";
import { needsSomeone } from "./question-list.js";
import { pmChecked, type BoardData, type BraidCard } from "./model.js";
import type { T3 } from "./t3.js";

export function withRanks(board: BoardData, braids: readonly Braid[], records: readonly ReviewRecord[], life: ReadonlyMap<string, Lifecycle>, gh: Github, t3: T3): BoardData {
  const byNumber = new Map(braids.map((b) => [b.number, b]));
  const atWork = (c: BraidCard): boolean => c.running || c.activity === "agent" || c.activity === "review" || c.stepSince !== undefined || t3.coordinators?.has(c.id) === true;
  return {
    ...board,
    braids: board.braids.map((c) => {
      const braid = byNumber.get(c.id);
      if (c.lane !== "In Progress" || braid === undefined) {
        return c;
      }
      const { startedAt, left } = rankOf("", withStatuses(braid, life, gh.prs), c.programme, records, life);
      // A card that waits for the user counts as waiting, whoever still runs beside the question (0205/D).
      const forUser = needsSomeone(c) && c.need?.verb === "asked";
      const own = !forUser && atWork(c);
      const work = own ? { atWork: true } : !forUser && pmChecked(c.id, t3) ? { atWork: true, pmCheck: true as const } : { atWork: false };
      return { ...c, rank: { left, ...(startedAt === undefined ? {} : { startedAt }) }, ...(t3.status.state === "ok" ? work : {}) };
    }),
  };
}
