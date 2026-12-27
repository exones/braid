import "./git-pin.ts";
import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { git, load, type world } from "./done-fixtures.ts";

// What the tests of the outgoing clicks (0204/A) share: requests to answer, what reached origin, and a remote that hangs, refuses or is away.

/* eslint-disable @typescript-eslint/no-explicit-any */
const Rec: any = await load("../../dist/braids/requests.js");
const Snoozes: any = await load("../../dist/braids/snoozes.js");

export type World = ReturnType<typeof world>;
export const ASKER = "33333333-aaaa-4bbb-8ccc-444444444444";
export const clickId = (n: number): string => `c-${String(n).padStart(12, "0")}`;
export const folder = (w: World): string => join(w.root, ".braid", "outgoing");
/** The files of the clicks on the list, oldest first. */
export const saved = (w: World): string[] => (existsSync(folder(w)) ? readdirSync(folder(w)).filter((n) => n.endsWith(".json")).sort() : []);

export async function until(what: string, cond: () => unknown, ms = 90_000): Promise<void> {
  for (const end = Date.now() + ms; ; ) {
    if (cond()) {
      return;
    }
    assert.ok(Date.now() < end, `waited ${ms} ms in vain: ${what}`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

/** An open question of 0001, or of another item. */
export const ask = (w: World, text: string, extra: object = {}): { code: string; handle: string } =>
  Rec.openRequest(w.root, { id: "0001", kind: "question", text, context: "Why.", options: ["Now", "Later"], at: "2026-12-20T10:00:00.000Z", thread: ASKER, ...extra });
/** A request as `root`'s clone has it. */
export const recordOf = (root: string, code: string): any => Rec.loadRecord(root).requests.find((r: any) => r.code === code);
export const endingsOf = (root: string, code: string): any[] => recordOf(root, code).events.filter((e: any) => ["answered", "withdrawn", "met"].includes(e.event));
export const closingOf = (root: string, code: string): any => Rec.closing(recordOf(root, code));
export const snoozeOf = (root: string, of: string): any => Snoozes.loadSnoozes(root).last.get(of) ?? null;

/** The clicks in the commits of `braid-records` on origin, oldest first, as the other computer (the clone `worker`) gets them. */
export function onOrigin(w: World): string[] {
  git(w.worker, "fetch", "-q", w.remote, "+refs/heads/braid-records:refs/remotes/origin/braid-records");
  return git(w.worker, "log", "--reverse", "--topo-order", "--format=%B", "refs/remotes/origin/braid-records")
    .split(/\r?\n/)
    .flatMap((l) => (l.startsWith("Braid-Click: ") ? [l.slice("Braid-Click: ".length)] : []));
}

/** Takes origin away from the board's clone, as a lost network does; the result brings it back. */
export function offline(w: World): () => void {
  git(w.root, "remote", "set-url", "origin", join(dirname(w.remote), "away.git"));
  return () => void git(w.root, "remote", "set-url", "origin", w.remote);
}

/** A git hook of origin or of the board's clone that waits, or ends as it is told to. `at` exists once a git process is in it. `remove`: the next git process finds none; one that runs still ends as told. */
export function hook(w: World, name: "pre-receive" | "post-receive" | "pre-push"): { readonly at: string; end(status: 0 | 1): void; remove(): void } {
  const base = dirname(w.remote);
  const dir = join(name === "pre-push" ? join(w.root, ".git") : w.remote, "hooks");
  const at = join(base, `${name}.at`);
  const go = join(base, `${name}.go`);
  const sh = (path: string): string => `'${path.replaceAll("\\", "/")}'`;
  mkdirSync(dir, { recursive: true });
  // A hook that nobody ends gives up after about two minutes, so no process outlives the tests for long.
  writeFileSync(join(dir, name), `#!/bin/sh\necho x >> ${sh(at)}\nn=0\nwhile [ ! -f ${sh(go)} ]; do\n  n=$((n+1))\n  [ $n -gt 1200 ] && exit 1\n  sleep 0.1\ndone\nexit $(cat ${sh(go)})\n`);
  chmodSync(join(dir, name), 0o755);
  return { at, end: (status) => writeFileSync(go, String(status)), remove: () => [join(dir, name), at].forEach((f) => rmSync(f, { force: true })) };
}

/** A fake `t3` that takes every send. */
export function sender(): { readonly t3: (root: string, args: readonly string[]) => Promise<{ status: number; stdout: string; stderr: string }>; readonly sent: { thread: string; text: string }[]; down: boolean } {
  const s = {
    sent: [] as { thread: string; text: string }[],
    down: false,
    t3: (_root: string, args: readonly string[]) => {
      if (s.down) {
        return Promise.resolve({ status: 1, stdout: "", stderr: "t3 is not running" });
      }
      if (args[1] === "send") {
        s.sent.push({ thread: args[2] as string, text: args[3] as string });
      }
      return Promise.resolve({ status: 0, stdout: args[1] === "list" ? "[]" : JSON.stringify({ thread: { status: "completed" } }), stderr: "" });
    },
  };
  return s;
}

export const fileOf = (w: World, n = 0): any => JSON.parse(readFileSync(join(folder(w), saved(w)[n] as string), "utf8"));

/** Works the list of a board's sources until it is empty, as the running board does. */
export async function sendAll(src: any): Promise<void> {
  src.outgoing.start({ changed: () => {}, refresh: () => {}, good: () => undefined });
  await until("the outgoing list is empty", () => src.outgoing.rows(undefined).length === 0);
  await src.outgoing.stop();
}
