// Requests per week that reach the PM (the decisions the testable classes stand for), from the records on origin/braid-requests.
// usage (from the repository root): node <this file>
import { loadRequests } from "../../A-decision-inventory-and-the-evaluation/harness/lib/records.mjs";
const reqs = loadRequests({ ref: "origin/braid-requests", cwd: process.cwd() });
const week = (iso) => { const d = new Date(iso); const day = (d.getUTCDay() + 6) % 7; d.setUTCDate(d.getUTCDate() - day); return d.toISOString().slice(0, 10); };
const rows = {};
for (const r of reqs) {
  const w = week(r.events[0].at);
  const x = (rows[w] ??= { all: 0, toPm: 0, withOptions: 0, withKey: 0, plans: 0 });
  x.all++;
  if (r.to === "pm") { x.toPm++; if (r.options?.length) x.withOptions++; if (r.key) x.withKey++; if (r.kind === "plan") x.plans++; }
}
console.log("week (Monday) | requests | to the PM | of those with options | with a stop-case key | plans");
for (const [w, x] of Object.entries(rows).sort()) console.log(`${w} | ${x.all} | ${x.toPm} | ${x.withOptions} | ${x.withKey} | ${x.plans}`);
