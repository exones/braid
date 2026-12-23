// `braid handoff <number>`: the newest hand-off of a braid, read from wherever the braid lives (the branch copy `braid view` reads, else the
// working tree), so a fresh coordinator session on the main checkout finds it from the number alone (.agents/skills/braid/references/handoff.md).
import { loadKnownBraids, loadLiveBraidsAsync } from "../braids/branches.js";
import { treeOf } from "../braids/branches.js";
import { UsageError, normaliseId } from "./usage-error.js";

export function handoffCommand(root: string, args: readonly string[]): string {
  if (args.length !== 1) {
    throw new UsageError("usage: braid handoff <number>  (a braid number like 0008)");
  }
  const id = normaliseId(args[0] ?? "");
  if (id.includes("/")) {
    throw new UsageError("braid handoff takes a braid number like 0008, not a strand");
  }
  const braid = loadKnownBraids(root, id).find((b) => b.number === id);
  if (braid === undefined) {
    throw new UsageError(`no braid ${id}`);
  }
  const tree = treeOf(root, braid);
  const dir = `${braid.folder}/handoffs`;
  const newest = newestIn(tree.list(dir));
  if (newest === undefined) {
    throw new UsageError(`braid ${id} has no hand-off (${dir}/ on ${braid.source?.branch ?? "the working tree"})`);
  }
  const text = tree.read(`${dir}/${newest}`) ?? "";
  return `Read from: ${braid.source?.branch ?? "working tree"}  ${dir}/${newest}\n\n${text.endsWith("\n") ? text : `${text}\n`}`;
}

/** The newest hand-off's file name of a list of entries: the names start with a UTC time, so the last in name order is the newest. */
function newestIn(entries: readonly { readonly name: string; readonly isDir: boolean }[]): string | undefined {
  return entries.filter((e) => !e.isDir && e.name.endsWith(".md")).map((e) => e.name).sort().at(-1);
}

/** The file name of a braid's newest hand-off; null when it has none or isn't known. The board's size valve asks for the braids of its cards, so they are read as the cards are, without blocking. */
export async function newestHandoff(root: string, id: string): Promise<string | null> {
  const braid = (await loadLiveBraidsAsync(root, id)).find((b) => b.number === id);
  return braid === undefined ? null : (newestIn(treeOf(root, braid).list(`${braid.folder}/handoffs`)) ?? null);
}
