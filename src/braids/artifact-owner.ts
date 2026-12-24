// Whose `~/.braid/artifacts/<repo>/` is (0088/H). The folder is named after the main checkout's folder and braid numbers start at 0001 in every
// project, so `clientA/api` and `clientB/api` share one, and one's finished 0005 says nothing about the other's. The prune may delete only when the
// folder is this project's alone: `.owner.json` in it names this checkout as the owner, which only `braid clean --own-artifacts` writes (the user
// says so; whoever runs first never takes it), no other project was seen using it, and no other listed project has the same folder name.
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { readProjects, samePath } from "../projects/list.js";
import { repoNameOf } from "./repo.js";
import { renameRetry } from "./state.js";

/** `mine`: this project's alone. `unclaimed`: nobody else is known, but nothing says so. `shared`: another project's too, or it can't be told. */
export type Owner = { readonly state: "mine" } | { readonly state: "unclaimed" | "shared"; readonly why: string };

interface OwnerRecord {
  readonly owner?: string;
  /** The main checkouts whose whole-project `braid clean --yes` ran with this folder name. */
  readonly seen: readonly string[];
}

export const OWNER_FILE = ".owner.json";
export const ownerFile = (folder: string): string => join(folder, OWNER_FILE);

function readOwner(file: string): OwnerRecord {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { seen: [] };
    }
    throw error;
  }
  const r = JSON.parse(text) as { owner?: unknown; seen?: unknown } | null;
  if (r === null || (r.owner !== undefined && typeof r.owner !== "string") || !Array.isArray(r.seen) || !r.seen.every((s) => typeof s === "string")) {
    throw new Error("not an owner record");
  }
  return r as OwnerRecord;
}

/** Whose `folder` is, for the project at `main` (its main checkout). `yes` notes the project as seen there; `claim` records it as the owner when no other is known. */
export function artifactOwner(home: string, folder: string, main: string, o: { readonly yes: boolean; readonly claim: boolean }): Owner {
  const file = ownerFile(folder);
  const repo = basename(folder);
  try {
    let r = readOwner(file);
    const write = (next: OwnerRecord): void => {
      const tmp = `${file}.${process.pid}.tmp`;
      writeFileSync(tmp, `${JSON.stringify(next, null, 1)}\n`);
      renameRetry(tmp, file);
      r = next;
    };
    if ((o.yes || o.claim) && !r.seen.some((s) => samePath(s, main))) {
      write({ ...r, seen: [...r.seen, main] });
    }
    const other = [...r.seen, ...(r.owner === undefined ? [] : [r.owner])].find((s) => !samePath(s, main));
    if (other !== undefined) {
      return { state: "shared", why: `${other} uses the same folder (${file})` };
    }
    const same = (name: string | null): boolean => name?.toLowerCase() === repo.toLowerCase();
    const twin = readProjects(home).find((p) => !samePath(p.path, main) && (same(basename(p.path)) || same(repoNameOf(p.path))));
    if (twin !== undefined) {
      return { state: "shared", why: `the listed project ${twin.name} (${twin.path}) has the same folder name` };
    }
    if (o.claim && r.owner === undefined) {
      write({ ...r, owner: main });
    }
    return r.owner !== undefined ? { state: "mine" } : { state: "unclaimed", why: "no record says the folder is this project's alone; braid clean --own-artifacts writes it" };
  } catch (error) {
    return { state: "shared", why: `whose folder it is can't be told (${error instanceof Error ? error.message : String(error)})` };
  }
}
