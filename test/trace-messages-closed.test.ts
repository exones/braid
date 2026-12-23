import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { load, scratch, world } from "./support/done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Messages from closed requests (0132/K): answers, forwards and withdrawals sit on requests that are no longer open, so the
// collector reads the whole record. This goes through the real loader on a requests branch; a loader that returns open requests
// only (the code before 0132/K) gives no answer, forward or withdrawal row and fails it.
const Rec: any = await load("../../dist/braids/requests.js");
const { collectMessages }: any = await load("../../dist/trace/messages.js");
const { openTrace }: any = await load("../../dist/trace/db.js");

const NOW = new Date("2026-12-05T12:00:00.000Z");
const CONFIG = { enabled: true, path: "", keepDays: 180, since: "2026-12-01T00:00:00.000Z" };
const iso = (min: number) => new Date(NOW.getTime() - 3_600_000 + min * 60_000).toISOString();

test("answers, forwards and withdrawals of closed requests become message rows with their braid", () => {
  const w = world();
  const open = (id: string, text: string, min: number) => Rec.openRequest(w.root, { id, kind: "question", text, at: iso(min), thread: "coord1", to: "pm", pm: "pm1", doneWhen: "answered" }).code;
  const answered = open("0132/D", "which way?", 1);
  const forwarded = open("0132/E", "may we?", 2);
  const withdrawn = open("0132/F", "never mind", 3);
  const stillOpen = open("0132", "still asked", 4);
  Rec.endRequest(w.root, answered, { state: "answered", who: "pm", text: "take A", at: iso(10) });
  Rec.forwardRequest(w.root, "0132/E", iso(11), "user decides", forwarded);
  Rec.endRequest(w.root, withdrawn, { state: "withdrawn", who: "coordinator", text: "not needed", at: iso(12) });
  assert.equal(Rec.loadRequests(w.root).length, 2, "the forwarded and the still-open request are open; the other two are closed");
  assert.ok(Rec.loadRecord(w.root).requests.some((r: any) => r.code === answered && r.state === "answered"));
  assert.ok(stillOpen.startsWith("q-"));

  mkdirSync(join(scratch, "m"), { recursive: true });
  const t3 = new DatabaseSync(join(scratch, "m", "t3.sqlite"));
  t3.exec("CREATE TABLE orchestration_v2_projection_messages (message_id TEXT, thread_id TEXT, run_id TEXT, role TEXT, created_at TEXT, payload_json TEXT)");
  t3.exec("CREATE TABLE orchestration_v2_projection_runs (run_id TEXT, completed_at TEXT)");
  t3.close();
  const db: DatabaseSync = openTrace(join(scratch, "m", "trace.sqlite"));
  const t3Path = join(scratch, "m", "t3.sqlite");
  const r = collectMessages(db, CONFIG, { t3Path, now: NOW, root: w.root });
  assert.equal(r.status, "ok");
  const rows = db.prepare("SELECT kind, braid, strand, sender_role, receiver_role FROM messages WHERE channel = 'request' ORDER BY at, id").all() as any[];
  const by = (kind: string, strand: string | null) => rows.filter((x) => x.kind === kind && x.strand === strand);
  assert.equal(by("answer", "D").length, 1, "the answer of a closed request is a row");
  assert.equal(by("answer", "D")[0].braid, "0132");
  assert.equal(by("answer", "D")[0].sender_role, "pm");
  assert.equal(rows.filter((x) => x.strand === "E" && x.sender_role === "pm" && x.receiver_role === "user").length, 1, "the forward is a row");
  assert.equal(rows.filter((x) => x.strand === "F").length, 2, "the opening and the withdrawal of a closed request");
  assert.equal(rows.filter((x) => x.strand === "F" && x.sender_role === "coordinator" && x.receiver_role === "pm" && x.kind === "report").length, 1, "the withdrawal");
  // Collecting again adds no rows.
  const n = (db.prepare("SELECT COUNT(*) AS n FROM messages").get() as any).n;
  collectMessages(db, CONFIG, { t3Path, now: NOW, root: w.root });
  assert.equal((db.prepare("SELECT COUNT(*) AS n FROM messages").get() as any).n, n);
  db.close();
});
