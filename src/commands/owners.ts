// Which thread owns a braid (`braid take`), on this computer: `.braid/owners.json`. Only a question of such an owner to the PM wakes the
// PM's thread (`wakePm`): coordinators of the older skills send the PM that message themselves, and would send it twice.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mainCheckout } from "../braids/repo.js";
import { loadRequests } from "../braids/requests.js";
import { locked, renameRetry } from "../braids/state.js";
import { handleOf } from "../braids/words.js";
import { deliver } from "../board/deliver.js";
import { runT3Slow } from "../board/t3.js";
import { me, type OwnerOptions } from "./owner-common.js";
import { pmOfBraid } from "./requests.js";

const ownersFile = (root: string): string => join(mainCheckout(root), ".braid", "owners.json");

function readOwners(file: string): Record<string, string> {
  try {
    const all: unknown = JSON.parse(readFileSync(file, "utf8"));
    return typeof all === "object" && all !== null && !Array.isArray(all) ? Object.fromEntries(Object.entries(all).filter((e): e is [string, string] => typeof e[1] === "string")) : {};
  } catch {
    return {}; // nobody took a braid yet
  }
}

/** The thread that took the braid on this computer; null for a braid of the older skills. */
export const ownerOf = (root: string, number: string): string | null => readOwners(ownersFile(root))[number] ?? null;

/** Records the calling thread as the owner of the braid. */
export function noteOwner(root: string, number: string, opts: OwnerOptions): void {
  const thread = me(opts);
  const file = ownersFile(root);
  if (thread === null || readOwners(file)[number] === thread) {
    return;
  }
  locked(
    file,
    () => {
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify({ ...readOwners(file), [number]: thread }, null, 2)}\n`);
      renameRetry(tmp, file);
    },
    "the record of owners",
  );
}

/** Wakes the PM for something of this braid: the board would remind it only after an hour. Says so when the PM can't be reached. */
export async function tellPm(root: string, id: string, text: string, opts: OwnerOptions, otherwise = "the board brings the request to the user"): Promise<string | null> {
  const pm = pmOfBraid(root, id);
  if (pm === null || pm === me(opts)) {
    return null;
  }
  const out = await deliver(opts.t3 ?? runT3Slow, root, pm, text);
  return out.ok ? null : `The PM's thread ${pm} can't be reached (${out.reason}); ${otherwise}. braid programme pm finds the PM.`;
}

/** After `braid ask`: the question an owner has just asked its PM (opened since `since`) wakes the PM. An FYI needs no answer, so it wakes nobody. */
export async function wakePm(root: string, args: readonly string[], since: Date, opts: OwnerOptions = {}): Promise<string | null> {
  const mine = me(opts);
  if (mine === null || !(args.includes("pm") || args.includes("--to=pm")) || !existsSync(ownersFile(root))) {
    return null;
  }
  const owners = readOwners(ownersFile(root));
  const asked = loadRequests(root).findLast((r) => r.to === "pm" && r.kind !== "look" && r.kind !== "review" && r.thread === mine && owners[r.id.slice(0, 4)] === mine && Date.parse(r.at) >= since.getTime());
  return asked === undefined ? null : await tellPm(root, asked.id, `${asked.id} asks you: ${asked.text} braid requests ${handleOf(asked)} prints it; answer with braid answer ${handleOf(asked)} "<your_answer>" --from pm.`, opts);
}
