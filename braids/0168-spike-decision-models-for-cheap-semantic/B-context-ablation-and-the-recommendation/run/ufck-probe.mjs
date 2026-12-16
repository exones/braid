// Builds the over-redaction probe's input: the six frozen contexts of O:q-ufck with "id-token: <secret>" put back to "id-token: write"
// (the request's own words; not a secret). Then run them as a pass:
//   node run/ufck-probe.mjs <contexts.jsonl> <out.jsonl>
//   node <harness>/cli.mjs pass --provider gemini-decisions --allow-external --contexts <out.jsonl> --pass ufck-probe --seed 300 --concurrency 1 --out run/ufck-probe --ledger run/fees.json --cap-usd 5
import fs from "node:fs";
import { readJsonl } from "../../A-decision-inventory-and-the-evaluation/harness/lib/ablation.mjs";
const [inFile, outFile] = process.argv.slice(2);
const rows = readJsonl(inFile).filter((c) => c.caseId === "O:q-ufck").map((c) => ({ ...c, text: c.text.replaceAll("id-token: <secret>", "id-token: write") }));
if (rows.length !== 6 || rows.some((c) => c.text.includes("<secret>"))) throw new Error("expected six contexts with no <secret> left");
fs.writeFileSync(outFile, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log(`${rows.length} contexts -> ${outFile}`);
