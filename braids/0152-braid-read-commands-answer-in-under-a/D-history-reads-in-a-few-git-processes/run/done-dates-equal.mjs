// Done dates of every Done item of a repository, three ways, compared: the base build's batch (prefetchDoneDates), the new
// build's batch, and the one-file-at-a-time `git log --follow` reader (doneDate), the reference both batches must equal.
//   node done-dates-equal.mjs <repo> <base-dist-dir> <new-dist-dir> [--no-reference]
import { pathToFileURL } from "node:url";
import path from "node:path";
const [repo, baseDist, newDist] = process.argv.slice(2);
const reference = !process.argv.includes("--no-reference");
const load = async (dist, file) => import(pathToFileURL(path.resolve(dist, file)).href);
async function dates(dist) {
  const done = await load(dist, "board/done.js");
  const store = await load(dist, "braids/store.js");
  done.resetDoneDates();
  const braids = store.loadBraids(repo);
  const items = braids.flatMap((b) => [b, ...b.strands]).filter((i) => i.brief.status === "Done");
  const head = done.headOf(repo);
  const t0 = Date.now();
  await done.prefetchDoneDates(repo, items, head);
  const batchMs = Date.now() - t0;
  const batch = new Map(items.map((i) => [i.folder, done.doneDate(repo, i.folder, i.source, () => { throw new Error("fell back to a sync git call"); }, head)]));
  let ref = null;
  if (reference) {
    done.resetDoneDates();
    ref = new Map(items.map((i) => [i.folder, done.doneDate(repo, i.folder, i.source, undefined, head)]));
  }
  return { batch, ref, batchMs, n: items.length };
}
const a = await dates(baseDist);
const b = await dates(newDist);
const diff = (x, y) => [...x].filter(([k, v]) => y.get(k) !== v).map(([k, v]) => `${k}: ${v} vs ${y.get(k)}`);
const withDate = [...b.batch.values()].filter((v) => v !== null).length;
console.log(`done items: base ${a.n}, new ${b.n}; with a date (new): ${withDate}; batch ms: base ${a.batchMs}, new ${b.batchMs}`);
if (a.n === 0 || a.n !== b.n || withDate === 0) { console.log("can't decide: nothing compared"); process.exit(3); }
const d1 = diff(a.batch, b.batch);
console.log(`base batch vs new batch: ${d1.length} differ`, d1.slice(0, 5));
let d2 = [];
if (reference) { d2 = diff(a.ref, b.batch); console.log(`--follow reference vs new batch: ${d2.length} differ`, d2.slice(0, 5)); }
process.exit(d1.length + d2.length === 0 ? 0 : 1);
