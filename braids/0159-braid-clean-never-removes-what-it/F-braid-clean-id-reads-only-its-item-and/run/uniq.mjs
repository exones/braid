import { readFileSync } from "node:fs";
const rows = readFileSync(process.argv[2], "utf8").trim().split("\n").map((l) => JSON.parse(l));
console.log("distinct output hashes:", [...new Set(rows.map((r) => r.outHash))].join(","));
console.log(rows.map((r) => `${r.round}${r.variant}:${r.wallS}s load${r.cpuLoadAndFreeGbBefore.split(" ")[0]}%`).join("  "));
