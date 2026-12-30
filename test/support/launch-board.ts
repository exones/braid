// A board process of its own, which the kill tests of 0204/D stop while T3 is asked: the outgoing list of the repository `argv[2]` with a Start
// and the fake T3 of `launch-t3.ts` in `argv[3]`, which hangs as `argv[4]` says (`before` or `after` it took the launch).
import { fakeT3 } from "./launch-t3.ts";
import { startClick } from "./launch-clicks.ts";

const [root = "", dir = "", mode = ""] = process.argv.slice(2);
const list = await startClick(root, fakeT3(dir, () => mode as "before" | "after"));
await list.list.save("start", { id: "0001" }, "c-000000000001");
list.list.start({ changed: () => {}, refresh: () => {}, good: () => list.good() });
setInterval(() => {}, 1000);
