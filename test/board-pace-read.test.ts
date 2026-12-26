// 0135/L: after "Read again", and after the header's refresh, the page's next request gets the new usage reading. The board is a real
// one over fake `gh` and `t3` runners, with the user's folder and T3's in a scratch folder.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { test } from "node:test";
import { listed, load, ok, repo, scratch } from "./support/start-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const { repoSources, startBoardWith, withPaceRead }: any = await load("../../dist/commands/board.js");
const { refresher }: any = await load("../../dist/pace/refresh.js");

const P = "Claude_Everix";
const MIN = 60_000;
const t3Home = join(scratch, "t3");
mkdirSync(join(t3Home, "caches"), { recursive: true });
process.env["T3CODE_HOME"] = t3Home;
/** T3's cache with a reading of this much used, taken then. */
function read(used: number, at: Date): void {
  writeFileSync(join(t3Home, "caches", `${P}.json`), JSON.stringify({ usageLimits: { checkedAt: at.toISOString(), windows: [{ id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: used, resetsAt: new Date(at.getTime() + 60 * 60 * MIN).toISOString(), windowDurationMins: 10080 }] } }));
}

test("after Read again, and after the header's refresh, the page's next request gets the new reading", async () => {
  const { root } = repo(false);
  writeFileSync(join(root, "BRAID.md"), `---\nmain: main\nci: none\nmodels:\n  worker: ${P} / claude-sonnet-5-5 / effort=medium\n---\n`);
  await listed([{ name: "proj", path: root }], async () => {
    read(20, new Date(Date.now() - 30 * MIN));
    const empty = () => Promise.resolve(ok([]));
    const again = refresher({ ask: () => (read(33, new Date()), Promise.resolve(null)) });
    // No timed refresh comes during the test.
    const board = await startBoardWith(withPaceRead(repoSources(root, empty, empty), again), join(scratch, "no-web"), 60 * MIN);
    try {
      const base = `http://127.0.0.1:${(board.server.address() as AddressInfo).port}`;
      const used = async (query: string): Promise<number> => {
        const answer: any = await (await fetch(`${base}/api/board${query}`)).json();
        return answer.limits.pace.providers.find((p: any) => p.instanceId === P).windows[0].used;
      };
      assert.equal(await used(""), 20);
      const said = await fetch(`${base}/api/action/pace-read`, { method: "POST", headers: { "content-type": "application/json", origin: base, "x-braid-token": board.token }, body: JSON.stringify({ provider: P }) });
      assert.deepEqual([said.status, ((await said.json()) as any).state], [200, "read"]);
      // The page asks this way once the action answered, and on its header's button.
      assert.equal(await used("?fresh=1"), 33, "Read again");
      read(47, new Date());
      assert.equal(await used("?fresh=1"), 47, "the header's refresh");
    } finally {
      await board.close();
    }
  });
});
