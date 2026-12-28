// 0097/E: the board answers at once after a start. A project still on its first read is in the answer with nothing read and no
// failure, and the page says so; one whose first read failed shows its failure, never "Loading…" for ever.
import "./support/git-pin.ts";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { nothingRead, readingLine, stillLoading } from "../web/src/reading.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const board: any = await import(new URL("../dist/commands/board.js", import.meta.url).href);

const scratch = mkdtempSync(join(tmpdir(), "braid-first-read-"));
after(() => rmSync(scratch, { recursive: true, force: true }));
const web = join(scratch, "web");
mkdirSync(web);
writeFileSync(join(web, "index.html"), "<p>board</p>");

interface Info { name: string; readAt: string | null; failure: string | null; problems: unknown[] }

async function serve(members: any[]) {
  const started = await board.startBoardWith(() => members, web, 600_000);
  const get = async (path: string): Promise<{ status: number; ms: number; text: string }> => {
    const began = performance.now();
    const r = await fetch(`${started.url}${path}`, { headers: { "x-braid-token": started.token } });
    return { status: r.status, text: await r.text(), ms: performance.now() - began };
  };
  return { started, get };
}

test("pages answer within 1 s while no project has finished its first read, each marked as being read", async () => {
  const release: (() => void)[] = [];
  const hung = board.demoMembers().slice(0, 2).map((m: any) => {
    const braids = m.src.braids.bind(m.src);
    return { name: m.name, src: { ...m.src, seed: undefined, braids: () => new Promise((done) => release.push(() => done(braids()))) } };
  });
  const { started, get } = await serve(hung);
  // Before the board closes: its close waits for the reads that run.
  after(async () => {
    release.forEach((r) => r());
    await started.close();
  });
  for (const path of ["", "api/projects", "api/all", "api/all?fresh=1"]) {
    const r = await get(path);
    assert.equal(r.status, 200, path);
    assert.ok(r.ms < 1_000, `${path} answered in ${Math.round(r.ms)} ms`);
    if (path !== "") {
      const projects = (JSON.parse(r.text) as { projects: Info[] }).projects;
      assert.deepEqual(projects.map((p) => [p.readAt, p.failure]), [[null, null], [null, null]], path);
      assert.equal(stillLoading(projects), true);
    }
  }
});

test("a project whose first read failed is shown with its failure, not as being read", async () => {
  const broken = board.demoMembers().slice(0, 2).map((m: any) => ({ name: m.name, src: { ...m.src, seed: undefined, braids: () => Promise.reject(new Error("braids unreadable")) } }));
  const { started, get } = await serve(broken);
  after(() => started.close());
  let projects: Info[] = [];
  for (let i = 0; i < 100 && !(projects.length > 0 && projects.every((p) => p.failure !== null)); i += 1) {
    await new Promise((done) => setTimeout(done, 50));
    projects = (JSON.parse((await get("api/all")).text) as { projects: Info[] }).projects;
  }
  assert.deepEqual(projects.map((p) => [p.readAt, p.failure]), [[null, "braids unreadable"], [null, "braids unreadable"]]);
  assert.equal(stillLoading(projects), false);
  assert.equal(readingLine(projects), null);
});

test("the page loads until a shown project is read, then names in one line the ones still on their first read", () => {
  const read = { name: "shop", readAt: "2026-12-24T10:00:00.000Z", failure: null };
  const fresh = (name: string) => ({ name, readAt: null, failure: null });
  const failed = { name: "mail", readAt: null, failure: "no" };
  assert.equal(stillLoading([fresh("api"), fresh("web")]), true);
  assert.equal(nothingRead([fresh("api"), fresh("web")]), true);
  assert.equal(readingLine([fresh("api")]), null);
  // One failed, another still being read: still loading; the failure has its own warning.
  assert.equal(stillLoading([failed, fresh("api")]), true);
  assert.equal(nothingRead([failed, fresh("api")]), false);
  assert.equal(stillLoading([read, fresh("api")]), false);
  assert.deepEqual(readingLine([read, fresh("api")]), { head: "Reading api for the first time.", rest: "Its braids and questions aren't shown yet." });
  assert.deepEqual(readingLine([read, fresh("api"), failed, fresh("web")]), { head: "Reading api and web for the first time.", rest: "Their braids and questions aren't shown yet." });
  assert.equal(readingLine([read, fresh("a"), fresh("b"), fresh("c")])?.head, "Reading a, b and c for the first time.");
  assert.equal(readingLine([read, failed]), null);
});
