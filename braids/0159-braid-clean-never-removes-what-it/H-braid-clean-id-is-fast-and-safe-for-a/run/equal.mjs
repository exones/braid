import { cleanCommand } from "./dist-new/commands/clean.js";
import { signedInThreads } from "./dist-new/t3/live.js";
import { writeFileSync } from "node:fs";
const [out] = process.argv.slice(2);
const root = "C:/code/everix4";
const run = async (name, args, extra) => {
  const t = performance.now();
  const text = await cleanCommand(root, args, { t3Limit: 900_000, progress: () => {}, ...extra });
  writeFileSync(`${out}/${name}.out`, text);
  console.log(name, ((performance.now() - t) / 1000).toFixed(1), "s", text.includes("T3 could not be read") ? "T3 FAILED" : "T3 ok");
};
await run("eq-whole", [], {});
await run("eq-item", ["0074"], { threads: signedInThreads() });
