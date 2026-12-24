// Free space (0088/H): of each drive holding the main checkout or a worktree folder, and when it is low. A drive is told by the device
// number of a folder on it; it is named by its root on Windows (`C:\`) and by the first such folder elsewhere (braid doesn't know the mount
// point). One `statfs` per folder, asynchronous and under a time limit, so a hung drive never holds up its caller.
import { existsSync, readFileSync } from "node:fs";
import { access, stat, statfs } from "node:fs/promises";
import { dirname, join, parse } from "node:path";
import { humanBytes } from "./artifacts.js";

/** The low-disk threshold when BRAID.md names none: the larger of these two. */
export const LOW_DISK_BYTES = 10 * 1024 ** 3;
export const LOW_DISK_SHARE = 0.05;

/** BRAID.md `disk-low:`: an amount (`20 GB`, `500 MB`) or a share of the drive (`8%`). */
export type Threshold = { readonly bytes: number } | { readonly share: number } | { readonly bytes: number; readonly share: number };

export const DEFAULT_THRESHOLD: Threshold = { bytes: LOW_DISK_BYTES, share: LOW_DISK_SHARE };

const UNITS: Readonly<Record<string, number>> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3, TB: 1024 ** 4 };

/** Parses a `disk-low:` value; null when it isn't one. */
export function parseThreshold(text: string): Threshold | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(%|B|KB|MB|GB|TB)\s*$/i.exec(text);
  if (m === null) {
    return null;
  }
  const n = Number(m[1]);
  const unit = (m[2] ?? "").toUpperCase();
  if (unit === "%") {
    return n > 0 && n < 100 ? { share: n / 100 } : null;
  }
  return { bytes: Math.round(n * (UNITS[unit] ?? 1)) };
}

/** The project's threshold: BRAID.md `disk-low:` when it parses, else the default; `error` names a value that doesn't. */
export function readThreshold(root: string): { readonly threshold: Threshold; readonly error?: string } {
  const file = join(root, "BRAID.md");
  let front = "";
  try {
    front = existsSync(file) ? (/^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, "utf8"))?.[1] ?? "") : "";
  } catch {
    return { threshold: DEFAULT_THRESHOLD };
  }
  const raw = /^disk-low:\s*["']?([^"'\r\n]*?)["']?\s*$/m.exec(front)?.[1];
  if (raw === undefined) {
    return { threshold: DEFAULT_THRESHOLD };
  }
  const t = parseThreshold(raw);
  return t === null ? { threshold: DEFAULT_THRESHOLD, error: `BRAID.md disk-low: "${raw}" is not an amount (20 GB) or a share (8%); the default applies` } : { threshold: t };
}

/** The free space below which a drive of `size` bytes is low. */
export function limitOf(t: Threshold, size: number): number {
  const byBytes = "bytes" in t ? t.bytes : 0;
  const byShare = "share" in t ? t.share * size : 0;
  return Math.max(byBytes, byShare);
}

/** One drive, as read. */
export interface Drive {
  /** `C:\` on Windows; the first folder read on it elsewhere. */
  readonly name: string;
  /** The folders asked about that are on it. */
  readonly folders: readonly string[];
  readonly free: number;
  readonly size: number;
}

/** A drive's reading, or why it has none. */
export type DriveRead = Drive | { readonly name: string; readonly folders: readonly string[]; readonly failed: string };

/** Reads one folder: its device and the free and total bytes of its drive. */
export type FreeReader = (folder: string) => Promise<{ readonly dev: number; readonly free: number; readonly size: number }>;

/** The readings still under way: a folder on a drive that hangs is asked once, not again at each reading, so hung calls never pile up. */
const asking = new Map<string, ReturnType<FreeReader>>();

export const statfsReader: FreeReader = (folder) => {
  const read = async () => {
    const at = await existing(folder);
    const [s, f] = await Promise.all([stat(at), statfs(at)]);
    return { dev: s.dev, free: f.bavail * f.bsize, size: f.blocks * f.bsize };
  };
  const p = asking.get(folder) ?? read().finally(() => asking.delete(folder));
  asking.set(folder, p);
  return p;
};

/** The nearest folder of `path` that exists (a worktree folder may not be made yet), else its root. Asynchronous: the board must not block on a drive. */
async function existing(path: string): Promise<string> {
  let p = path;
  while (dirname(p) !== p) {
    try {
      await access(p);
      return p;
    } catch {
      p = dirname(p);
    }
  }
  return p;
}

const within = <T>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`no answer within ${Math.round(ms / 1000)} s`)), ms);
    timer.unref?.();
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });

/** The drives holding `folders`, each read once, in the order first met; a folder that doesn't answer within `limitMs` is named as failed. */
export async function readDrives(folders: readonly string[], read: FreeReader = statfsReader, limitMs = 10_000): Promise<DriveRead[]> {
  const asked = [...new Set(folders)];
  const results = await Promise.all(asked.map(async (f) => {
    try {
      return { f, r: await within(read(f), limitMs) };
    } catch (error) {
      return { f, failed: error instanceof Error ? error.message : String(error) };
    }
  }));
  const drives = new Map<string, { name: string; folders: string[]; free: number; size: number } | { name: string; folders: string[]; failed: string }>();
  for (const x of results) {
    const winName = process.platform === "win32" ? parse(x.f).root.toUpperCase() : null;
    const key = "r" in x ? `dev:${x.r.dev}` : `fail:${winName ?? x.f}`;
    const had = drives.get(key);
    if (had !== undefined) {
      had.folders.push(x.f);
      continue;
    }
    drives.set(key, "r" in x ? { name: winName ?? x.f, folders: [x.f], free: x.r.free, size: x.r.size } : { name: winName ?? x.f, folders: [x.f], failed: x.failed });
  }
  return [...drives.values()];
}

/** Whether a drive's free space is below the threshold. */
export const isLow = (d: Drive, t: Threshold): boolean => d.free < limitOf(t, d.size);

/** The warning line of a low drive, as `braid doctor` and the board say it. */
export function lowDiskLine(d: { readonly name: string; readonly free: number; readonly size: number }, t: Threshold): string {
  return `drive ${d.name} is low on space: ${humanBytes(d.free)} free of ${humanBytes(d.size)}, below ${humanBytes(limitOf(t, d.size))}. braid clean --yes removes what braid left behind; braid doctor lists what stays`;
}
