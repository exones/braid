// A programme's hold as braid wrote it before 0180: one record per open braid, tagged with the programme. The product only reads and
// clears such records now, so the tests of older holds write them here, through the same store.
import { load } from "./done-fixtures.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
const Pauses: any = await load("../../dist/braids/pauses.js");
const Holds: any = await load("../../dist/braids/holds.js");

/** Tags every one of `braids` that has no hold of its own, as `braid pause --programme` of 0.2.0 did; a limit pause goes under the hold. */
export function tagHold(root: string, slug: string, braids: readonly string[], h: { words: string; who: string; waitsFor: string | null; thread: string; at: Date }): string[] {
  return Pauses.editPauses(root, (list: any[]) => {
    const held: string[] = [];
    let next = [...list];
    for (const braid of braids) {
      const old = next.find((p) => p.braid === braid);
      if (old !== undefined && Pauses.reasonOf(old) === "hold") {
        continue;
      }
      next = [...next.filter((p) => p.braid !== braid), { ...Holds.holdRecord(braid, h, slug), ...(old === undefined ? {} : { limit: old }) }];
      held.push(braid);
    }
    return { next, out: held };
  });
}

/** Its release, as the product clears them. */
export const tagGo = (root: string, slug: string): string[] => Holds.clearTagged(root, slug).map((p: any) => p.braid);
