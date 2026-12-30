// The Working lane (0135/N, docs/board.md "Working"), as round 3 of the approved mockups in 0135/K's folder: grouped by project and
// programme and sorted by the pace's rule, each card with its position, what works on it or that it waits, and the mark that it goes
// back after its step. The order and the counts are in src/board/working.ts.
import { useContext, type ReactNode } from "react";
import type { TaggedCard } from "./api.ts";
import { goesBackBraids, type PaceBoard } from "../../src/board/pace-view.ts";
import { smallFixWords, sortWorking, workingCounts, type WorkingCounts } from "../../src/board/working.ts";
import { GOES_BACK_WORDS, type GoesBack } from "../../src/pace/order.ts";
import { MarksContext } from "./CardMark.tsx";
import { GroupContext, GroupHeading, groupsOf, lineHoldOf, useFolded } from "./Groups.tsx";

/** What a Working card shows beside its own: its position in its programme, and the lines under its progress. */
export interface WorkingInfo {
  /** Null while a click that moved it here is going out (0204/C): the record doesn't have it yet. */
  readonly position: number | null;
  /** "2 strands left", under closest to done; null otherwise. */
  readonly left: string | null;
  /** "● at work · worker on 0204/B" or "⏳ waiting · CI"; null when another line says it, or T3 can't be read. */
  readonly line: { readonly atWork: boolean; readonly text: string } | null;
  readonly goesBack: boolean;
}

export const strandsLeft = (n: number): string => `${n} strand${n === 1 ? "" : "s"} left`;

/** Who works on it now: the running strands' roles, the braid's own thread's, else its coordinator. */
function whoWorks(b: TaggedCard): string {
  const strands = b.strands.filter((s) => s.running || s.activity === "agent" || s.activity === "review").map((s) => `${s.threadRole ?? (s.activity === "review" ? "reviewer" : "worker")} on ${s.id}`);
  if (strands.length > 0) {
    return strands.join(", ");
  }
  if (b.running || b.activity === "agent" || b.activity === "review") {
    return b.threadRole ?? "agent";
  }
  return b.pmCheck === true ? "the PM's live check" : "coordinator";
}

/** The line under a card's progress; `shown`: the card already says why it waits (its waits badge). */
export function workLine(b: TaggedCard, quiet: boolean, shown: boolean): WorkingInfo["line"] {
  if (b.atWork === true) {
    return { atWork: true, text: `at work · ${whoWorks(b)}` };
  }
  if (shown) {
    return null;
  }
  return { atWork: false, text: `waiting${quiet ? " · paused, holds no place" : b.activity === "checks" ? " · CI" : ""}` };
}

export function WorkLine({ line }: { line: NonNullable<WorkingInfo["line"]> }) {
  return line.atWork ? <div data-work="at" className="mt-1.5 text-xs text-blue-700">● {line.text}</div> : <div data-work="waiting" className="mt-1.5 text-xs text-slate-600">⏳ {line.text}</div>;
}

export const GoesBackMark = () => (
  <div data-goes-back className="mt-1.5 rounded-md border-l-[3px] border-blue-600 bg-blue-50 px-1.5 py-1 text-[12.5px] text-blue-950">
    ↩ Goes back after this step
  </div>
);

export const PositionBadge = ({ position }: { position: number }) => (
  <span title={`Position ${position} of its programme's braids in Working`} className="inline-flex size-5 flex-none items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">{position}</span>
);

const Counts = ({ counts, limit }: { counts: WorkingCounts; limit: number | null }) => (
  <>
    <b>{counts.atWork}</b> at work, <b>{counts.waiting}</b> waiting{limit === null ? "" : ` · limit ${limit}`}{smallFixWords(counts.smallFixes)}
  </>
);

export function WorkingLane({ cards, pace, onSort, render }: {
  cards: readonly TaggedCard[];
  pace: PaceBoard | null;
  onSort: () => void;
  render: (b: TaggedCard, working: WorkingInfo) => ReactNode;
}) {
  const scope = useContext(GroupContext);
  const marks = useContext(MarksContext);
  const moved = (b: TaggedCard): boolean => marks.get(`${b.project}/${b.id}`)?.kind === "going";
  const [isFolded, toggle] = useFolded("In Progress");
  const rule: GoesBack = pace?.settings?.goesBack ?? "started";
  const marked = goesBackBraids(pace);
  const quiet = new Set((pace?.providers ?? []).flatMap((p) => p.quiet.map((t) => `${t.project}/${t.id.slice(0, 4)}`)));
  const holds = new Set((pace?.providers ?? []).flatMap((p) => p.taken.map((t) => `${t.project}/${t.id.slice(0, 4)}`)));
  const fixes = new Set(scope.programmes.flatMap((p) => p.sprinters.map((s) => `${p.project}/${s.id}`)));
  const smallFix = (b: TaggedCard): boolean => fixes.has(`${b.project}/${b.id}`);
  const limitOf = (project: string, programme: string | null): number | null => (programme === null ? null : (scope.programmes.find((p) => p.project === project && p.slug === programme)?.limit ?? null));
  const groups = groupsOf(cards, (c) => c.programme);
  const info = (b: TaggedCard, at: number | null): WorkingInfo => {
    const key = `${b.project}/${b.id}`;
    // The waits badge or the line's note on the card already says it waits (the card shows none for a switch's own stop).
    const said = b.waitsOn != null && !(b.waitsOn.reason === "hold" && b.heldWith !== undefined);
    return {
      position: at,
      left: rule === "done" ? strandsLeft(b.rank?.left ?? 1) : null,
      line: b.atWork === undefined ? null : workLine(b, quiet.has(key) && !holds.has(key), said),
      goesBack: marked.has(key),
    };
  };
  const only = scope.heads === "none" && groups.length === 1 ? groups[0] : undefined;
  const total = workingCounts(cards, smallFix);
  return (
    <>
      {total !== null && (
        <p data-working-counts className="mx-1 text-[13px] text-slate-800">
          <Counts counts={total} limit={only === undefined ? null : limitOf(only.project, only.programme)} />
        </p>
      )}
      {pace?.settings != null && (
        <p className="mx-1 mb-2 text-[12.5px] text-slate-600">
          Sorted by:{" "}
          <button type="button" data-sorted-by onClick={onSort} className="cursor-pointer text-blue-700 underline max-md:min-h-11">{GOES_BACK_WORDS[rule]}</button>
        </p>
      )}
      {groups.map((g) => {
        const sorted = sortWorking(g.items, rule);
        const folded = scope.heads !== "none" && isFolded(g.key);
        const counts = workingCounts(g.items, smallFix);
        return (
          <section key={g.key} aria-label={`${scope.heads === "project" ? `${g.project} · ` : ""}${g.programme ?? "no programme"}`}>
            <GroupHeading
              project={g.project}
              programme={g.programme}
              count={g.items.length}
              hold={lineHoldOf(scope, g.project, g.programme)}
              folded={folded}
              onToggle={() => toggle(g.key)}
              sub={counts === null ? null : <Counts counts={counts} limit={limitOf(g.project, g.programme)} />}
            />
            {!folded && sorted.map((b, i) => <div key={`${b.project}/${b.id}`} data-working={b.id}>{render(b, info(b, moved(b) ? null : sorted.slice(0, i + 1).filter((c) => !moved(c)).length))}</div>)}
          </section>
        );
      })}
    </>
  );
}
