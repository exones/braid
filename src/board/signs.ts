// The two marks a card carries (0205/D): it waits for the user, or something broke. Neither moves it: the lane says how far it is.
// What waits is the panel's own questions and rows, so an answered one takes its mark off the card at the click (0204); what broke is
// the card's needs, told with who was told of it (src/board/climb.ts). Pure and free of Node imports: the page and the tests share it.
// The pause's mark, a click's and an FYI's are other marks, each its own.
import type { BraidCard, Need, StrandCard } from "./model.js";
import { isActive } from "./question-list.js";
import type { Question } from "./questions.js";
import type { PanelRow } from "./rows.js";

/** "Waits for you": the words and the codes of the questions and rows it opens, the first first. */
export interface WaitsSign {
  readonly text: string;
  readonly codes: readonly string[];
}

/** "Something broke", or an alarm the user left. */
export interface BrokeSign {
  readonly key: string;
  /** `Checks failed 25 min ago`. */
  readonly title: string;
  /** The need's own words, for the tooltip. */
  readonly detail: string;
  /** Words the card shows under the title: why a thread failed, what is wrong with a coordinator. */
  readonly text?: string;
  /** Who was told and who is next; `you left it at 13:05`; null when it has no line, or it is the user's (`row`). */
  readonly line: string | null;
  /** The panel's row of it, when it is in the panel: "nobody acted · it's in your Questions". */
  readonly row: string | null;
  /** Red; false for one the user left and for a merge the PM still has. */
  readonly red: boolean;
  /** The strand it is on; null for the braid's own. */
  readonly who: string | null;
}

export interface Signs {
  readonly waits: WaitsSign | null;
  readonly broke: readonly BrokeSign[];
}

type Card = Pick<BraidCard, "id" | "lane" | "need" | "ownNeed" | "heldMerge" | "strands" | "total" | "coordinator">;

/** What an alarm is called where no clock can say more (a held braid, T3 not read). */
const PLAIN: Readonly<Record<string, string>> = { "checks failed": "Checks failed", stalled: "Stalled", unreadable: "Brief can't be read", "long turn": "Long turn", limit: "Usage limit" };

const chain = (need: Need | null | undefined): Need[] => (need == null ? [] : [need, ...chain(need.also)]);

interface Entry {
  readonly code: string;
  readonly item: string;
  readonly merge: number | null;
  readonly question: boolean;
  readonly since: string;
}

function waitsOf(card: Card, questions: readonly Question[], rows: readonly PanelRow[]): WaitsSign | null {
  const asked: Entry[] = questions
    .filter((q) => q.programme === null && q.id.slice(0, 4) === card.id && q.kind !== "look" && isActive(q))
    .map((q) => ({ code: q.code, item: q.id, merge: q.kind === "review" ? (q.pr?.number ?? null) : null, question: q.kind !== "review", since: q.since }));
  const rowed: Entry[] = rows
    .filter((r) => (r.kind === "merge" || r.kind === "t3") && r.owner.braid === card.id)
    .map((r) => ({ code: r.code, item: r.id, merge: r.kind === "merge" ? (r.pr?.number ?? null) : null, question: r.kind === "t3", since: r.since }));
  const all = [...asked, ...rowed];
  const first = all[0];
  if (first === undefined) {
    return null;
  }
  const strands = new Set(all.flatMap((w) => (w.item.includes("/") ? [w.item] : [])));
  const merges = all.filter((w) => w.merge !== null).length;
  const text =
    all.length === 1 && first.merge !== null
      ? `Merge PR #${first.merge}`
      : strands.size >= 2
        ? `Waits for you: ${strands.size} of ${card.total} strands`
        : merges === 0
          ? `Waits for you: ${all.length} question${all.length === 1 ? "" : "s"}`
          : merges === all.length
            ? `Waits for you: ${merges} merges`
            : `Waits for you: ${all.length - merges} question${all.length - merges === 1 ? "" : "s"}, ${merges} merge${merges === 1 ? "" : "s"}`;
  return { text, codes: all.map((w) => w.code) };
}

function brokeOf(card: Card, rows: readonly PanelRow[]): BrokeSign[] {
  const found: { need: Need; who: string | null }[] = [
    ...chain(card.need).map((need) => ({ need, who: need.who })),
    ...chain(card.ownNeed).map((need) => ({ need, who: null })),
    ...card.strands.flatMap((s: StrandCard) => chain(s.need).map((need) => ({ need, who: s.id }))),
  ];
  // A merge in the panel is its row's mark; another item's merge of the braid keeps its own.
  const merging = (need: Need, who: string | null): boolean => rows.some((r) => r.kind === "merge" && r.owner.braid === card.id && (r.id === (who ?? card.id) || (need.pr !== null && r.pr?.number === need.pr)));
  // A limit used up for the week, or a pause that failed: one row over several braids, which says it for the card too.
  const shared = rows.filter((r) => (r.kind === "limit" || r.chip === "pause") && r.braids?.includes(card.id) === true);
  const out: BrokeSign[] = [];
  const seen = new Set<string>();
  const add = (sign: BrokeSign): void => {
    if (!seen.has(sign.key)) {
      seen.add(sign.key);
      out.push(sign);
    }
  };
  for (const { need, who } of found) {
    const alarm = need.alarm;
    // A request and a T3 wait are questions; a merge in the panel is its row's.
    if (need.code !== undefined || need.t3 === true || need.kind === "question" || (need.kind === "limit" && shared.length > 0) || (need.kind === "review" && (alarm === undefined || merging(need, who)))) {
      continue;
    }
    const row = alarm === undefined || alarm.left !== null ? undefined : rows.find((r) => r.name === alarm.name);
    add({
      key: alarm?.name ?? `${who ?? card.id} ${need.kind}`,
      title: alarm?.title ?? `${PLAIN[need.kind] ?? need.kind}${need.age === null ? "" : ` ${need.age} ago`}`,
      detail: need.failure?.full ?? need.text,
      ...(need.failure === undefined ? {} : { text: need.text }),
      line: alarm === undefined ? null : alarm.left !== null ? `you left it at ${alarm.left}` : row === undefined ? alarm.line : null,
      row: row?.name ?? null,
      red: alarm === undefined || (alarm.left === null && (!alarm.merge || alarm.user)),
      who,
    });
  }
  // A merge nobody asked for of a held or paused braid: its own mark, whatever needs the card has.
  for (const { heldMerge: mark, who } of [{ heldMerge: card.heldMerge, who: null }, ...card.strands.map((s) => ({ heldMerge: s.heldMerge, who: s.id }))]) {
    if (mark !== undefined) {
      add({ key: mark.name, title: mark.title, detail: mark.title, line: null, row: null, red: false, who });
    }
  }
  const model = card.coordinator?.alarm;
  if (model !== undefined) {
    const row = model.left === null ? rows.find((r) => r.name === model.name) : undefined;
    add({ key: model.name, title: model.title, detail: card.coordinator?.warning ?? "", ...(card.coordinator?.warning == null ? {} : { text: card.coordinator.warning }), line: model.left !== null ? `you left it at ${model.left}` : row === undefined ? model.line : null, row: row?.name ?? null, red: model.left === null, who: null });
  }
  for (const r of shared) {
    if (!out.some((s) => s.row === r.name)) {
      add({ key: r.name, title: r.text, detail: r.detail, line: null, row: r.name, red: true, who: null });
    }
  }
  return out;
}

export function cardSigns(card: Card, questions: readonly Question[], rows: readonly PanelRow[]): Signs {
  return { waits: waitsOf(card, questions, rows), broke: brokeOf(card, rows) };
}
