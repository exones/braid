// A wrapper for the output check: runs the built CLI next to it with --fresh added to the commands that take it.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("../../../../dist/cli.js", import.meta.url));
const args = process.argv.slice(2);
if (["list", "view", "requests", "status"].includes(args[0] ?? "")) args.push("--fresh");
const r = spawnSync(process.execPath, [cli, ...args], { stdio: "inherit" });
process.exitCode = r.status ?? 1;
