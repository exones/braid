import { FormatError, parseFrontMatter, type FrontValue } from "./frontmatter.js";

/** The stored statuses, in the board's words (0162/A). Queued and Held are not stored. */
export const STATUSES = ["Backlog", "Planned", "Working", "Done", "Dropped"] as const;
export type Status = (typeof STATUSES)[number];

/** The words briefs used before 0162, still read: each maps to the word that replaced it. Writers never write them. */
export const OLD_STATUSES: Readonly<Record<string, Status>> = { Outline: "Backlog", "To Do": "Planned", "In Progress": "Working" };

/**
 * Done or Dropped: nothing more happens to the item, and it isn't open (0162/A). The one rule for every reader that asks
 * whether an item is over: clean, the fast-lane slots, wakes on a braid, holds, plan notes, `braid list --open`. A
 * dependency is the exception: only Done releases it (`dependencyBlock`).
 */
export const finished = (status: Status): boolean => status === "Done" || status === "Dropped";

/**
 * Why an item's dependencies hold it, or null when every one is Done (0162/A, the coordinator's decision): a dropped
 * dependency never releases its dependants silently, it holds them until it is dropped too or the dependency goes.
 * `statusOf` gives each dependency's status as every reader sees it; an unknown one holds.
 */
export function dependencyBlock(deps: readonly string[], statusOf: (id: string) => Status | undefined): string | null {
  const dropped = deps.filter((d) => statusOf(d) === "Dropped");
  if (dropped.length > 0) {
    return `depends on dropped ${dropped.join(", ")}: drop it too or change its dependencies`;
  }
  const open = deps.filter((d) => statusOf(d) !== "Done");
  return open.length > 0 ? `blocked by ${open.join(", ")}` : null;
}

/** The status a stored word means, a new word or an old one; null for any other word. Case matters, as in the brief. */
export function statusWord(word: string): Status | null {
  return (STATUSES as readonly string[]).includes(word) ? (word as Status) : Object.hasOwn(OLD_STATUSES, word) ? (OLD_STATUSES[word] ?? null) : null;
}

export const DELIVERY_MODES = ["epic", "main"] as const;
export type Delivery = (typeof DELIVERY_MODES)[number];

export interface Section {
  readonly title: string;
  readonly text: string;
}

export interface Brief {
  readonly id: string;
  readonly title: string;
  readonly status: Status;
  readonly labels: readonly string[];
  readonly dependencies: readonly string[];
  /** Braids only: ids of open braids this one overlaps; the other braid's brief is never edited. Empty for a strand. */
  readonly related: readonly string[];
  readonly order: number | null;
  /** Braids only; `epic` when the front matter leaves it out. Always null for a strand. */
  readonly delivery: Delivery | null;
  /** Braids only: the autonomy preset this braid runs on; null when the brief leaves it out (the project default applies). */
  readonly autonomy: string | null;
  readonly body: string;
  readonly sections: readonly Section[];
}

/** `0002` for a braid, `0002/A` for a strand. */
export const BRAID_ID = /^\d{4}$/;
export const STRAND_ID = /^\d{4}\/[A-Z]{1,2}$/;

const KEYS = new Set(["id", "title", "status", "labels", "dependencies", "related", "order", "delivery", "autonomy"]);

/** A preset name: lowercase letters and digits joined by single hyphens, like a folder slug. */
export const PRESET_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface SectionLine {
  readonly text: string;
  /** The `## ` heading the line is under; null before the first one. */
  readonly section: string | null;
  /** True for a heading line itself. */
  readonly heading: boolean;
  /** Inside a code fence (indented or not), its opening line included. */
  readonly fenced: boolean;
}

/** Every line of a Markdown text with the section it is in; headings inside code fences don't count. */
export function sectionLines(body: string): SectionLine[] {
  let section: string | null = null;
  // The marker of the open fence; it closes at a line of the same character, at least as long, with nothing after it.
  let open: string | null = null;
  return body.split(/\r?\n/).map((text) => {
    // A backtick fence's info string holds no backtick: such a line is inline code, not a fence.
    const [, marker, rest = ""] = /^[ \t]*(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(text) ?? [];
    let fence = open !== null;
    if (marker !== undefined) {
      if (open === null) {
        open = marker;
        fence = true;
      } else if (marker.startsWith(open) && rest.trim() === "") {
        open = null;
        fence = false;
      }
    }
    const heading = fence ? null : /^## +(.+?)\s*$/.exec(text);
    if (heading) {
      section = heading[1] ?? "";
    }
    return { text, section, heading: heading !== null, fenced: fence };
  });
}

export function parseSections(body: string): Section[] {
  const sections: { title: string; lines: string[] }[] = [];
  for (const line of sectionLines(body)) {
    if (line.heading) {
      sections.push({ title: line.section ?? "", lines: [] });
    } else {
      sections.at(-1)?.lines.push(line.text);
    }
  }
  return sections.map(({ title, lines }) => ({ title, text: lines.join("\n").trim() }));
}

export interface Step {
  readonly text: string;
  readonly done: boolean;
}

/**
 * The boxes under `## Steps`: how the one agent of an item builds it, ticked as it goes. An indented line right below a box goes on with its
 * text. What stands in an HTML comment that opens a line (one in a line may be code), and the form's own `<…>`, is no step.
 */
export function stepsOf(body: string): Step[] {
  const steps: { text: string; readonly done: boolean }[] = [];
  let last: { text: string } | null = null;
  for (const l of sectionLines(body.replace(/^[ \t]*<!--[\s\S]*?-->/gm, (c) => c.replace(/[^\n]/g, "")))) {
    if (l.fenced || l.section?.toLowerCase() !== "steps") {
      last = null;
      continue;
    }
    const box = /^[-*]\s+\[([ xX])\]\s+(.*?)\s*$/.exec(l.text);
    if (box !== null) {
      const step = { text: box[2] ?? "", done: box[1] !== " " };
      steps.push(step);
      last = step;
    } else if (last !== null && /^\s+(?![-*+]\s|\d+[.)]\s)\S/.test(l.text)) {
      last.text += ` ${l.text.trim()}`;
    } else {
      last = null;
    }
  }
  return steps.filter((s) => !/^<[^<>]*>$/.test(s.text));
}

/**
 * Parses a brief.md. `expectedId` is the id the folder implies; the front matter must
 * match it. Every error names `file`.
 */
export function parseBrief(text: string, file: string, expectedId: string): Brief {
  const front = parseFrontMatter(text, file);
  const where = (key: string) => {
    const line = front.lines.get(key);
    return line === undefined ? "" : `line ${line}: `;
  };
  for (const key of front.fields.keys()) {
    if (!KEYS.has(key)) {
      throw new FormatError(file, `${where(key)}unknown key: ${key}`);
    }
  }
  const text1 = (key: string, required: boolean): string | null => {
    const value: FrontValue | undefined = front.fields.get(key);
    if (value === undefined) {
      if (required) {
        throw new FormatError(file, `missing key: ${key}`);
      }
      return null;
    }
    if (typeof value !== "string" || value === "") {
      throw new FormatError(file, `${where(key)}${key} must be a non-empty value`);
    }
    return value;
  };
  const list = (key: string): readonly string[] => {
    const value = front.fields.get(key);
    if (value === undefined) {
      return [];
    }
    if (typeof value === "string") {
      throw new FormatError(file, `${where(key)}${key} must be a list, like [a, b]`);
    }
    return value;
  };

  const strand = STRAND_ID.test(expectedId);
  const id = text1("id", true) ?? "";
  if (id !== expectedId) {
    throw new FormatError(file, `${where("id")}id ${id} does not match its folder (expected ${expectedId})`);
  }
  const title = text1("title", true) ?? "";
  const stored = text1("status", true) ?? "";
  const status = statusWord(stored);
  if (status === null) {
    throw new FormatError(file, `${where("status")}status must be one of ${STATUSES.join(", ")} (older briefs: ${Object.keys(OLD_STATUSES).join(", ")}); got: ${stored}`);
  }
  const labels = list("labels");
  const dependencies = list("dependencies");
  for (const dep of dependencies) {
    if (!BRAID_ID.test(dep) && !STRAND_ID.test(dep)) {
      throw new FormatError(file, `${where("dependencies")}dependency must be a braid or strand id like 0002 or 0002/A; got: ${dep}`);
    }
    if (dep === id) {
      throw new FormatError(file, `${where("dependencies")}${id} depends on itself`);
    }
  }
  const related = list("related");
  if (strand && front.fields.has("related")) {
    throw new FormatError(file, `${where("related")}related is set per braid, not per strand`);
  }
  for (const other of related) {
    if (!BRAID_ID.test(other)) {
      throw new FormatError(file, `${where("related")}related must hold braid ids like 0002; got: ${other}`);
    }
    if (other === id) {
      throw new FormatError(file, `${where("related")}${id} is related to itself`);
    }
  }
  const orderText = text1("order", false);
  let order: number | null = null;
  if (orderText !== null) {
    if (!/^\d+$/.test(orderText)) {
      throw new FormatError(file, `${where("order")}order must be a whole number; got: ${orderText}`);
    }
    order = Number(orderText);
  }
  const deliveryText = text1("delivery", false);
  let delivery: Delivery | null = null;
  if (strand) {
    if (deliveryText !== null) {
      throw new FormatError(file, `${where("delivery")}delivery is set per braid, not per strand`);
    }
  } else {
    delivery = "epic";
    if (deliveryText !== null) {
      if (!(DELIVERY_MODES as readonly string[]).includes(deliveryText)) {
        throw new FormatError(file, `${where("delivery")}delivery must be epic or main; got: ${deliveryText}`);
      }
      delivery = deliveryText as Delivery;
    }
  }
  const autonomy = text1("autonomy", false);
  if (autonomy !== null) {
    if (strand) {
      throw new FormatError(file, `${where("autonomy")}autonomy is set per braid, not per strand`);
    }
    if (!PRESET_NAME.test(autonomy)) {
      throw new FormatError(file, `${where("autonomy")}autonomy must be a preset name like steady; got: ${autonomy}`);
    }
  }
  return {
    id,
    title,
    status,
    labels,
    dependencies,
    related,
    order,
    delivery,
    autonomy,
    body: front.body,
    sections: parseSections(front.body),
  };
}
