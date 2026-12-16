// Reads braid's request records (the braid-requests record branch, or a directory of the same files).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export function git(args, { cwd = process.cwd(), input, allowFail = false, buffer = false } = {}) {
  try {
    const out = execFileSync("git", args, { cwd, input, maxBuffer: 512 * 1024 * 1024, stdio: ["pipe", "pipe", "pipe"] });
    return buffer ? out : out.toString("utf8");
  } catch (e) {
    if (allowFail) return null;
    throw e;
  }
}

/** All request records, oldest first: from a directory of requests/*.json, or from a git ref holding them. */
export function loadRequests({ dir, ref, cwd } = {}) {
  let out = [];
  if (dir) {
    const d = fs.existsSync(path.join(dir, "requests")) ? path.join(dir, "requests") : dir;
    out = fs.readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => JSON.parse(fs.readFileSync(path.join(d, f), "utf8")));
  } else {
    const blobs = git(["ls-tree", "-r", ref, "--", "requests/"], { cwd }).split("\n").filter(Boolean).map((l) => l.split(/\s+/)[2]);
    const buf = git(["cat-file", "--batch"], { cwd, input: blobs.join("\n") + "\n", buffer: true });
    let i = 0;
    while (i < buf.length) {
      const nl = buf.indexOf(10, i);
      const size = Number(buf.subarray(i, nl).toString().split(" ")[2]);
      out.push(JSON.parse(buf.subarray(nl + 1, nl + 1 + size).toString("utf8")));
      i = nl + 1 + size + 1;
    }
  }
  return out.sort((a, b) => a.events[0].at.localeCompare(b.events[0].at));
}

export const ev = (r, name) => r.events.find((e) => e.event === name);
export const evAt = (r, name) => ev(r, name)?.at ?? null;
export const opened = (r) => r.events[0].at;
