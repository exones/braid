// Whether one commit is in another (`inHead`, `for-each-ref --merged`) never changes for a pair of commit ids, so a read-only
// run keeps what it learned in `.braid/ancestry-cache.json` of the main checkout and the next run starts no process for a pair it
// knows (0152/J). Only read-only runs (`setReadRun`) load or save it; a missing, damaged or unreadable file is read as empty.
// An answer is wrong only if the commits in a repository are rewritten in place (`git replace`, grafts); the file can be deleted.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isReadRun } from "./gitio.js";
import { mainCheckoutOf } from "./repo.js";

/** The most pairs kept (the newest): about 85 bytes each. */
const KEEP = 4000;
const SHA = /^[0-9a-f]{40}(?:[0-9a-f]{24})?:[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

export class Ancestry {
  private readonly map = new Map<string, boolean>();
  private readonly fresh = new Set<string>();
  private file: string | null = null;
  private attached = false;

  /** Starts using the cache file of `root`'s project (once, in a read-only run); without one, only what this process learns is kept. */
  attach(root: string): void {
    if (this.attached || !isReadRun()) {
      return;
    }
    this.attached = true;
    try {
      const main = mainCheckoutOf(root);
      this.file = main === null ? null : join(main, ".braid", "ancestry-cache.json");
      if (this.file !== null) {
        for (const [k, v] of read(this.file)) {
          this.map.set(k, v);
        }
        process.once("exit", () => this.save());
      }
    } catch {
      this.file = null;
    }
  }

  get(key: string): boolean | undefined {
    return this.map.get(key);
  }
  has(key: string): boolean {
    return this.map.has(key);
  }
  set(key: string, value: boolean): void {
    this.map.set(key, value);
    if (this.file !== null && SHA.test(key)) {
      this.fresh.add(key);
    }
  }

  private save(): void {
    const file = this.file;
    if (file === null || this.fresh.size === 0) {
      return;
    }
    try {
      const all = new Map(read(file));
      for (const key of this.fresh) {
        all.delete(key);
        all.set(key, this.map.get(key) === true);
      }
      const out = Object.fromEntries([...all].slice(-KEEP));
      const dir = join(file, "..");
      if (!existsSync(dir)) {
        mkdirSync(dir, { recursive: true });
      }
      const ignore = join(dir, ".gitignore");
      if (!existsSync(ignore)) {
        writeFileSync(ignore, "*\n");
      }
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, JSON.stringify(out), "utf8");
      try {
        renameSync(tmp, file);
      } catch (error) {
        rmSync(tmp, { force: true });
        throw error;
      }
    } catch {
      // a cache that can't be written is only a missed speed-up
    }
  }
}

function read(file: string): [string, boolean][] {
  try {
    const raw = JSON.parse(readFileSync(file, "utf8")) as unknown;
    if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
      return [];
    }
    return Object.entries(raw).flatMap(([k, v]): [string, boolean][] => (SHA.test(k) && typeof v === "boolean" ? [[k, v]] : []));
  } catch {
    return [];
  }
}
