// The verdict rules of scripts/measure-braid.mjs and the output judge of scripts/compare-braid-output.mjs (0152/A).
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const load = (path: string) => import(pathToFileURL(fileURLToPath(new URL(path, import.meta.url))).href);
const { verdict, summary }: any = await load("../scripts/measure-braid.mjs");
const { judge, foldPair }: any = await load("../scripts/compare-braid-output.mjs");

const runs = (center: number, spread: number, n = 10) => summary(Array.from({ length: n }, (_, i) => center + ((i % 3) - 1) * spread));

test("faster only when the ranges are apart, beyond the A/A noise and the threshold", () => {
  assert.match(verdict(runs(100, 2), runs(50, 2), 0.02).word, /^faster/);
  assert.match(verdict(runs(100, 2), runs(160, 2), 0.02).word, /^slower/);
  assert.equal(verdict(runs(100, 1), runs(108, 1), 0.02).word, "can't decide", "apart and beyond the noise, but under the 10% threshold");
  assert.equal(verdict(runs(100, 20), runs(80, 20), 0.02).word, "can't decide", "the ranges touch");
  assert.equal(verdict(runs(100, 2), runs(50, 2), 0.6).word, "can't decide", "inside the A/A noise");
});

test("same only inside the bound; too few runs are not a verdict", () => {
  assert.equal(verdict(runs(100, 2), runs(101, 2), 0.01).word, "same");
  assert.equal(verdict(runs(100, 2), runs(101, 2), 0.2).word, "can't decide", "a noisy build can't show a small difference");
  assert.equal(verdict(runs(100, 2, 2), runs(50, 2, 2), 0.02).word, "can't decide");
  assert.match(verdict(runs(100, 2, 3), runs(50, 2, 3), 0.02).word, /indicative/);
});

test("the output judge finds a planted difference, and compares something", () => {
  const same = { stdout: "a\nb\n", stderr: "", code: 0 };
  assert.equal(judge("view", [same, same], same, new Set()).state, "identical");
  const planted = judge("view", [same, same], { ...same, stdout: "a\nB\n" }, new Set());
  assert.equal(planted.state, "different");
  assert.match(planted.details.join(" "), /line 2/);
  assert.equal(judge("view", [same, same], { ...same, code: 1 }, new Set()).state, "different");
  const empty = { stdout: "", stderr: "", code: 0 };
  assert.equal(judge("view", [empty, empty], empty, new Set()).state, "can't decide");
  assert.equal(judge("view", [same, { ...same, stdout: "x\n" }], same, new Set()).state, "can't decide", "the old build's two reads differ");
  const broken = { stdout: "", stderr: "Error: Cannot find module 'x'", code: 1 };
  assert.equal(judge("view", [broken, broken], broken, new Set()).state, "can't decide", "a build that did not start is not identical output");
});

test("an age may grow by one unit between runs; a wrong age still fails", () => {
  const used = new Set<string>();
  const out = (age: string) => ({ stdout: `leftover  x  ${age}  0385\nrequest  y  3d  0001\n`, stderr: "", code: 0 });
  assert.equal(judge("inbox", [out("64d"), out("64d")], out("65d"), used).state, "identical", "one day older");
  assert.deepEqual([...used], ["age"]);
  const off = judge("inbox", [out("64d"), out("64d")], out("66d"), new Set());
  assert.equal(off.state, "different", "off by two days: a real difference");
  assert.match(off.details.join(" "), /64d.*66d/);
  assert.equal(judge("inbox", [out("64d"), out("64d")], out("64h"), new Set()).state, "different", "another unit");
  assert.equal(judge("inbox", [out("64d"), out("64d")], out("63d"), new Set()).state, "identical", "one day younger");
  assert.equal(judge("inbox", [out("64d"), out("66d")], out("64d"), new Set()).state, "can't decide", "the old build's reads moved by more than one");
  const [a, b] = foldPair("view", "built 64d ago\n", "built 65d ago\n");
  assert.equal(a, "built <ago:d>\n");
  assert.equal(a, b);
  const [c, d] = foldPair("view", "Status: 64d\n", "Status: 99d\n");
  assert.equal(c, "Status: 64d\n", "the age rule covers its commands only");
  assert.equal(d, "Status: 99d\n");
  const [e, f] = foldPair("inbox", "x 64d\ny 3d\n", "x 64d\n");
  assert.notEqual(e, f, "another count of ages folds nothing");
});
