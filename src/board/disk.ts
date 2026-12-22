// The board's disk and leftover lines (0088/H, docs/board.md "Disk and leftovers"). Each board read takes the last lines at once and never
// waits: at most once every `DISK_EVERY_MS` a refresh starts in the background, reads `.braid/leftovers.json` (what the last whole-project
// `braid clean --yes`, the board's own sweep among them, kept, with the sizes it measured) and the free space of the drives holding the main
// checkout and the worktree folders, and gives up after `DISK_LIMIT_MS`, keeping the lines it had. It walks no folder: sizes are measured by
// the sweep and `braid doctor`, off the board's read path. The lines join the amber warnings under the header.
import { partialText } from "../braids/artifacts.js";
import { isLow, lowDiskLine, readDrives, readThreshold, statfsReader, type DriveRead, type FreeReader, type Threshold } from "../braids/disk.js";
import { leftoversFile, readLeftoversAsync, type CleanReport } from "../braids/leftover-record.js";
import { mainCheckout } from "../braids/state.js";
import { agentsDir } from "../braids/worktree-folders.js";

/** The board reads the disk at most this often. */
export const DISK_EVERY_MS = 5 * 60_000;
/** A reading not done by then is dropped; the board keeps its last lines. */
export const DISK_LIMIT_MS = 20_000;

export interface DiskReading {
  readonly leftovers: CleanReport | null;
  readonly drives: readonly DriveRead[];
  readonly threshold: Threshold;
}

export type DiskRead = (root: string) => Promise<DiskReading>;

/** The real reading: the record and the drives of the main checkout, the braid worktree folder and the folders the record names. */
export const diskRead = (free: FreeReader = statfsReader): DiskRead => async (root) => {
  const leftovers = await readLeftoversAsync(leftoversFile(root));
  const drives = await readDrives([mainCheckout(root), agentsDir(root), ...(leftovers?.homes ?? [])], free);
  return { leftovers, drives, threshold: readThreshold(root).threshold };
};

/** The board's lines for a reading: the leftover line when clean kept folders, and a warning per low drive. */
export function diskLines(r: DiskReading): string[] {
  const out: string[] = [];
  const s = r.leftovers?.storage;
  const stores = s === undefined ? "" : `; artifacts: this project ${partialText(s.project)}, all ${partialText(s.machine)}; NuGet caches ${partialText(s.nuget)}`;
  const kept = (r.leftovers?.folders ?? []).filter((f) => f.active !== true);
  if (kept.length > 0) {
    const bytes = kept.reduce((n, f) => n + (f.bytes ?? 0), 0);
    const unmeasured = kept.filter((f) => f.bytes === undefined).length;
    out.push(`Leftovers: braid clean kept ${kept.length} folder${kept.length === 1 ? "" : "s"}, ${partialText({ bytes, unmeasured })}, at its last run${stores}. braid doctor lists them with why`);
  }
  for (const d of r.drives) {
    if (!("failed" in d) && isLow(d, r.threshold)) {
      out.push(`${lowDiskLine(d, r.threshold)}${kept.length > 0 || s === undefined ? "" : stores.replace(/^; /, ". ")}`);
    }
  }
  return out;
}

export interface DiskWatchOptions {
  readonly read?: DiskRead;
  readonly now?: () => number;
  readonly everyMs?: number;
  readonly limitMs?: number;
}

/** The board's `warnings` part: returns the last lines at once and starts a refresh in the background when one is due. */
export function diskWatch(root: string, opts: DiskWatchOptions = {}): () => string[] {
  const read = opts.read ?? diskRead();
  const now = opts.now ?? Date.now;
  const every = opts.everyMs ?? DISK_EVERY_MS;
  const limit = opts.limitMs ?? DISK_LIMIT_MS;
  let lines: string[] = [];
  let readAt = Number.NEGATIVE_INFINITY;
  let running = false;
  return () => {
    const t = now();
    if (!running && t - readAt >= every) {
      readAt = t;
      running = true;
      let timer: NodeJS.Timeout | undefined;
      const late = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), limit);
        timer.unref?.();
      });
      // A reading that hangs (a drive that doesn't answer) holds back the next one until it ends, so hung reads never pile up; the board
      // answers with its last lines meanwhile.
      const reading = read(root).catch(() => null).finally(() => {
        clearTimeout(timer);
        running = false;
      });
      void Promise.race([reading, late]).then((r) => {
        if (r !== null) {
          lines = diskLines(r);
        }
      }).catch(() => undefined); // a reading that can't be shown: the last lines stand
    }
    return lines;
  };
}

