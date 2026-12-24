// The board's side of news (0196/C, docs/board.md "The worklist"): what it would tell a PM and that needs no answer goes to the
// PM's worklist, and its next message to a thread with news ends with their number. `braid news` writes the same entries
// (src/commands/news.ts); the message for news nothing named for 2 hours is the sweep's (src/board/sweep-queue.ts).
import type { GateNews } from "./notices.js";
import { watched } from "./valve.js";
import type { Waker } from "./wake.js";
import { newsLines, openNews, unnamedNews, type WorklistStore } from "./worklist.js";

export interface NewsBox extends GateNews {
  /** A step before the senders: the PM threads the sweep watches. News is left only for these: elsewhere nothing would name it. */
  readonly watch: Waker;
}

/** `on`: whether the sweep runs now (signed in to T3 and its database read); off, everything is sent as ever. */
export function newsBox(store: WorklistStore, on: () => boolean): NewsBox {
  /** Per project: each refresh reads one, and a click on the page may be about any. */
  const pms = new Map<string, ReadonlySet<string>>();
  const takes = (thread: string): boolean => on() && [...pms.values()].some((threads) => threads.has(thread));
  return {
    watch: async ({ root, good }) => {
      pms.set(root, new Set(watched(good.board, good.t3, good.sig, null).flatMap((w) => (w.kind === "pm" ? [w.thread] : []))));
    },
    takes,
    async leave(thread, news, text, at) {
      if (!takes(thread)) {
        return false;
      }
      try {
        await store.change(thread, (had) => newsLines(had, { thread: null, braid: news.braid, about: news.about, text }, at));
        return true;
      } catch {
        return false; // a file that can't be written: the message goes
      }
    },
    line(thread) {
      if (!on()) {
        return null;
      }
      try {
        const list = store.read(thread);
        const due = unnamedNews(list).map((e) => e.run);
        if (due.length === 0) {
          return null;
        }
        return {
          text: `and ${openNews(list).length} news: braid worklist`,
          named: async () => void (await store.change(thread, () => [{ kind: "named", runs: due, at: new Date().toISOString() }])),
        };
      } catch {
        return null; // the sweep names a file that can't be read
      }
    },
  };
}
