// What a read-only run learned about Git objects and commits, kept between runs in `.braid/` of the main checkout (0152/J).
// All of it is a pure function of an object id, so it can never be stale: whether one commit is in another (a pair of commit
// ids), a commit's `braids/` listing, and a blob's text. A run that isn't read-only (`setReadRun`: tests, the board, every command
// that writes) never loads or saves, except a cache made with `everyRun` (the merged PRs of src/board/accepted-prs.ts). A missing, damaged or unreadable file is read as empty, and an entry that doesn't have the
// expected shape is dropped. A cache that can't be written is only a missed speed-up. The only way one is wrong is a repository
// that rewrites its objects in place (`git replace`, grafts); each file can simply be deleted.
import { tmpOf } from "./tmp.js";
import { locked, renameRetry } from "./state.js";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isReadRun } from "./gitio.js";
import { mainCheckoutOf } from "./repo.js";

const SHA = "[0-9a-f]{40}(?:[0-9a-f]{24})?";
/** A pair of commit ids, `<commit>:<target>`. */
export const PAIR = new RegExp(`^${SHA}:${SHA}$`);
/** One object id. */
export const OID = new RegExp(`^${SHA}$`);

export interface KeptOptions<V> {
  /** The file in `.braid/`. */
  readonly file: string;
  /** Whether a key is one this cache keeps. */
  readonly key: RegExp;
  /** The value as stored, or null for one that is not kept (a failed read, a missing blob). */
  readonly store: (value: V) => unknown;
  /** The value back from what was stored, or undefined for something that isn't one. */
  readonly load: (stored: unknown) => V | undefined;
  /** The most entries kept (the newest). */
  readonly entries: number;
  /** The most bytes of the file; the oldest entries go first. */
  readonly bytes: number;
  /** Also loaded and written by a run that isn't read-only. Nothing is saved at exit: the owner calls `flush`. */
  readonly everyRun?: boolean;
  /** Whether the value the file has stays instead of the one being saved: it is the better of the two. */
  readonly keeps?: (inFile: V, saved: V) => boolean;
}

/** A `Map` that a read-only run fills from, and adds to, its file in `.braid/`. */
export class KeptMap<V> {
  private readonly map = new Map<string, V>();
  private readonly fresh = new Set<string>();
  private readonly disk = new Set<string>();
  private path: string | null = null;
  private attached = false;

  constructor(private readonly o: KeptOptions<V>) {}

  /** Starts using the file of `root`'s project, once, and only in a read-only run unless the cache is `everyRun`. */
  attach(root: string): void {
    if (this.attached || (!isReadRun() && this.o.everyRun !== true)) {
      return;
    }
    this.attached = true;
    try {
      const main = mainCheckoutOf(root);
      this.path = main === null ? null : join(main, ".braid", this.o.file);
      if (this.path !== null) {
        for (const [k, v] of this.read()) {
          this.map.set(k, v);
          this.disk.add(k);
        }
        if (this.o.everyRun !== true) {
          process.once("exit", () => this.save());
        }
      }
    } catch {
      this.path = null;
    }
  }

  get(key: string): V | undefined {
    return this.map.get(key);
  }
  /** Whether the value of `key` is the one the file had, not one this process set. */
  fromDisk(key: string): boolean {
    return this.disk.has(key);
  }
  has(key: string): boolean {
    return this.map.has(key);
  }
  get size(): number {
    return this.map.size;
  }
  /** `keep` false: this process remembers it, the file does not. */
  set(key: string, value: V, keep = true): void {
    this.map.set(key, value);
    this.disk.delete(key);
    if (keep && this.path !== null && this.o.key.test(key) && this.o.store(value) !== null) {
      this.fresh.add(key);
    }
  }
  /** Empties what this process holds; the file is not touched. */
  clear(): void {
    this.map.clear();
    this.disk.clear();
  }
  /**
   * Writes what was added since the last write now, so a command cut off later has kept it. One writer at a time, under the
   * file's lock, waited for up to `waitMs`; a lock that can't be had or a write that fails changes nothing, and the next flush
   * tries again.
   */
  flush(waitMs = 1_000): void {
    const file = this.path;
    if (file === null || this.fresh.size === 0 || !existsSync(join(file, ".."))) {
      return;
    }
    try {
      locked(file, () => this.save(), "a cache", () => {}, waitMs);
    } catch {
      // only a missed speed-up
    }
  }

  private read(): [string, V][] {
    try {
      const raw = JSON.parse(readFileSync(this.path ?? "", "utf8")) as unknown;
      if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
        return [];
      }
      return Object.entries(raw).flatMap(([k, v]): [string, V][] => {
        const value = this.o.key.test(k) ? this.o.load(v) : undefined;
        return value === undefined ? [] : [[k, value]];
      });
    } catch {
      return [];
    }
  }

  private save(): void {
    const file = this.path;
    if (file === null || this.fresh.size === 0) {
      return;
    }
    try {
      const all = new Map<string, unknown>(this.read().map(([k, v]) => [k, this.o.store(v)]));
      for (const key of this.fresh) {
        const value = this.map.get(key) as V;
        const stored = this.o.store(value);
        const there = all.get(key);
        if (there !== undefined && this.o.keeps?.(there as V, value) === true) {
          continue;
        }
        if (stored !== null) {
          all.delete(key);
          all.set(key, stored);
        }
      }
      let entries = [...all].slice(-this.o.entries);
      let text = JSON.stringify(Object.fromEntries(entries));
      while (text.length > this.o.bytes && entries.length > 1) {
        entries = entries.slice(Math.ceil(entries.length / 4));
        text = JSON.stringify(Object.fromEntries(entries));
      }
      const dir = join(file, "..");
      if (!existsSync(dir)) {
        return; // a read command makes no `.braid` of its own (the package proof checks it), and never makes a deleted project again
      }
      const ignore = join(dir, ".gitignore");
      if (!existsSync(ignore)) {
        writeFileSync(ignore, "*\n");
      }
      const tmp = tmpOf(file);
      writeFileSync(tmp, text, "utf8");
      try {
        renameRetry(tmp, file);
        this.fresh.clear();
      } catch (error) {
        rmSync(tmp, { force: true });
        throw error;
      }
    } catch {
      // a cache that can't be written is only a missed speed-up
    }
  }
}

/** Whether one commit is in another, by `<commit>:<target>`. */
export const ancestryMap = (): KeptMap<boolean> =>
  new KeptMap<boolean>({ file: "ancestry-cache.json", key: PAIR, store: (v) => v, load: (s) => (typeof s === "boolean" ? s : undefined), entries: 4000, bytes: 1_000_000 });

/** A blob's text by its id; a blob that couldn't be read (null) is never kept, and neither is a large one. */
export const blobMap = <V extends string | null>(): KeptMap<V> =>
  new KeptMap<V>({ file: "blob-cache.json", key: OID, store: (v) => (typeof v === "string" && v.length <= 100_000 ? v : null), load: (s) => (typeof s === "string" ? (s as V) : undefined), entries: 6000, bytes: 6_000_000 });
