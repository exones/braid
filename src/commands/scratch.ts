// Where a braid's agents put what isn't part of the change: scripts, logs, screenshots, test data. Without a folder of their own they leave it
// in the temporary folder, in `~/.braid` or in the project. `braid take` and the reviewer's first message name the folder, and the merge
// deletes it. `scratch:` in BRAID.md's front matter moves it: `~/…` or a full path is a folder outside the project, anything else one
// inside the braid's own checkout, which goes with that.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, normalize } from "node:path";
import { braidHome } from "../notify/config.js";
import { mainCheckout } from "../braids/repo.js";
import { agentsDir } from "../braids/worktree-folders.js";
import { workFolder } from "../braids/worktrees.js";
import { git } from "./owner-common.js";
import type { ItemRef, OwnerOptions } from "./owner-common.js";
import { UsageError } from "./usage-error.js";

/** The `scratch:` of BRAID.md's front matter, or null. */
function setting(root: string): string | null {
  let text: string;
  try {
    text = readFileSync(join(root, "BRAID.md"), "utf8");
  } catch {
    return null;
  }
  const front = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const value = /^scratch:[ \t]*(.*?)[ \t]*$/m.exec(front)?.[1]?.replace(/^(["'])(.*)\1$/, "$2") ?? "";
  return value === "" || value.startsWith("<") ? null : value; // the template's own text says nothing
}

/** The folder outside the project that holds this project's scratch folders; null when each is inside its checkout (`inside`). */
function place(root: string, opts: OwnerOptions): { readonly outside: string } | { readonly inside: string } {
  const main = mainCheckout(root);
  const home = opts.home ?? braidHome();
  const value = setting(main);
  const project = basename(agentsDir(main, opts.env ?? process.env, home));
  if (value === null) {
    return { outside: join(home, "scratch", project) };
  }
  if (/^~[\\/]/.test(value)) {
    return { outside: join(home, "..", value.slice(2), project) };
  }
  if (isAbsolute(value)) {
    return { outside: join(value, project) };
  }
  const inside = normalize(value).replaceAll("\\", "/").replace(/\/+$/, "");
  if (inside === "." || inside === "" || /^(?:\.\.|\.git)(?:[\\/]|$)/.test(inside)) {
    throw new UsageError(`BRAID.md scratch: "${value}" is no folder inside the project; give one like temp, ~/scratch or a full path`);
  }
  return { inside };
}

/** Makes the scratch folder of an item, or of its reviewer, and names it. `checkout`: where the item is worked on. */
export function scratchFolder(root: string, checkout: string, t: Pick<ItemRef, "number" | "letter">, opts: OwnerOptions, reviewer = false): string {
  const at = place(root, opts);
  const name = `${workFolder(t.number, t.letter)}${reviewer ? "-review" : ""}`;
  // A reviewer works in a checkout of its own, which isn't known here; inside the owner's it has its own folder.
  const folder = "outside" in at ? join(at.outside, name) : join(checkout, at.inside, ...(reviewer ? ["review"] : []));
  // A folder with the project's own files would lose every new one of them: Git would ignore it without a word.
  const ignored = "inside" in at && git(checkout, "check-ignore", "-q", `${at.inside}/x`).status === 0;
  if ("inside" in at && !ignored && git(checkout, "ls-files", "--", `:(icase,literal)${at.inside}`).stdout.trim() !== "") {
    throw new UsageError(`BRAID.md scratch: "${at.inside}" holds files of the project; give a folder of its own like temp, ~/scratch or a full path`);
  }
  mkdirSync(folder, { recursive: true });
  if ("inside" in at && !ignored) {
    writeFileSync(join(checkout, at.inside, ".gitignore"), "*\n"); // the folder ignores itself, so nothing in it is committed
  }
  return folder;
}

export const SCRATCH_RULE = "whatever you make that isn't part of the change goes there: scripts, logs, screenshots, test data. It is deleted after the merge";

/** Deletes what a braid, its strands and its reviewers left in their scratch folders; the names of those that wouldn't go. */
export function dropScratch(root: string, number: string, opts: OwnerOptions): string[] {
  const at = place(root, opts);
  if (!("outside" in at)) {
    return []; // it goes with the checkout
  }
  let names: string[];
  try {
    names = readdirSync(at.outside);
  } catch {
    return [];
  }
  return names.filter((n) => n === number || n.startsWith(`${number}-`)).filter((n) => {
    try {
      rmSync(join(at.outside, n), { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      return false;
    } catch {
      return true; // a program still has a file of it open
    }
  });
}
