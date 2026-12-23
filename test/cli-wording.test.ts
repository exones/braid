import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { load } from "./support/start-fixtures.ts";

// 0187/C: the wording of hold refusals, hold lines and `braid times`.

/* eslint-disable @typescript-eslint/no-explicit-any */
const { askWhich }: any = await load("../../dist/board/switch.js");
const { statusLine }: any = await load("../../dist/board/pause.js");
const { line }: any = await load("../../dist/commands/times.js");

test("release <n> under a held programme and Hold all names the Hold all command too (dlv0)", () => {
  const programme = { slug: "demo", words: "usage" };
  const both = askWhich("0011", { programme, all: "2026-12-22T10:00:00.000Z" });
  assert.match(both, /held with its programme pm\/demo and by Hold all/);
  assert.match(both, /pm\/demo and Hold all stay held/);
  assert.match(both, /braid release --all /);
  const one = askWhich("0011", { programme, all: null });
  assert.match(one, /pm\/demo stays held/);
  assert.doesNotMatch(one, /--all|Hold all/);
});

test("a hold the user made reads as the user's in braid status, not the coordinator's (ro45)", () => {
  const record = { reason: "hold", braid: "0001", thread: "3194eef8-be42-44a2-a629-d671c5689e4d", by: "coordinator", who: "user", at: "2026-12-22T10:00:00.000Z", task: null, words: "stop" };
  const out = statusLine({ record, text: "Held" }, new Date("2026-12-22T11:00:00.000Z"));
  assert.match(out, /by the user 3194eef8/);
  assert.doesNotMatch(out, /by coordinator/);
});

test("braid times names the base of a handover span with no launch record (p1z6)", () => {
  const out = line({ id: "0001", launched: null, handover: "2026-12-22T10:18:00.000Z", pr: { number: 3, createdAt: "2026-12-22T10:00:00.000Z", mergedAt: null } });
  assert.match(out, /handover \+18m \(from PR open\)/);
});
