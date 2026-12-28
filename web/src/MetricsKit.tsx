// What the Metrics views share (0132/F): number formats, role colours (the mockups' tokens, set in index.css), the hover tooltip.
import { useState, type PointerEvent, type ReactNode } from "react";
import { clock as boardClock } from "../../src/board/time.ts";

const ROLE_VAR: Readonly<Record<string, string>> = { pm: "--s1", coordinator: "--s2", worker: "--s3", reviewer: "--s4", researcher: "--s5", sprinter: "--s6", checker: "--s7" };
/** A role's colour as a CSS value (`var(--s2)`); unknown roles are grey. */
export const roleColour = (role: string): string => `var(${ROLE_VAR[role] ?? "--ink2"})`;

/** Effective usage with a unit: 1.2k, 3.4M. */
export function fmt(n: number): string {
  return n >= 1e9 ? `${(n / 1e9).toFixed(2)}G` : n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : String(Math.round(n));
}

/** An axis label: short, no trailing zeros (2.5M, 250M). */
export function axisLabel(n: number): string {
  const g = (v: number, u: string) => `${+v.toFixed(1)}${u}`;
  return n >= 1e9 ? g(n / 1e9, "G") : n >= 1e6 ? g(n / 1e6, "M") : n >= 1e3 ? g(n / 1e3, "k") : String(Math.round(n));
}

/** A round top for the y axis and its ticks. */
export function niceTicks(max: number): number[] {
  if (max <= 0) {
    return [0, 1];
  }
  const step0 = max / 4;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * mag >= step0) ?? 10) * mag;
  const ticks: number[] = [];
  for (let v = 0; v < max + step; v += step) {
    ticks.push(v);
    if (v >= max) {
      break;
    }
  }
  return ticks;
}

/** Local `HH:MM` of a time. */
export const clock = (ms: number): string => boardClock(new Date(ms).toISOString(), new Date());

/** A gap as `4h 12m`, `35m`, `50s`. */
export function span(ms: number): string {
  const m = Math.round(ms / 60_000);
  return ms < 60_000 ? `${Math.round(ms / 1000)}s` : m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`;
}

/** The tooltip: `bind(content)` goes on an element; `node` is rendered once. A mouse leaving hides it; on a touch screen a tap shows it and a tap on the empty chart hides it. */
export function useTip(): { bind: (content: ReactNode) => Record<string, unknown>; clear: () => void; node: ReactNode } {
  const [tip, setTip] = useState<{ x: number; y: number; content: ReactNode } | null>(null);
  const show = (content: ReactNode) => (e: PointerEvent) => {
    e.stopPropagation();
    setTip({ x: e.clientX, y: e.clientY, content });
  };
  const bind = (content: ReactNode) => ({ onPointerMove: show(content), onPointerDown: show(content), onPointerLeave: (e: PointerEvent) => e.pointerType === "mouse" && setTip(null) });
  const node = tip === null ? null : (
    <div role="tooltip" className="tip" style={{ left: Math.max(4, Math.min(tip.x + 12, window.innerWidth - 290)), top: tip.y + 14 }}>
      {tip.content}
    </div>
  );
  return { bind, clear: () => setTip(null), node };
}

/** Colour keys for a chart. */
/** What the strand figures leave out: a project that can't be read, a list of pull requests cut at its limit. */
export function ItemNotes({ notes }: { notes: readonly string[] }) {
  return <>{notes.map((n) => <p key={n} role="note" className="note" data-item-note>{n}.</p>)}</>;
}

export function Legend({ items, label }: { items: readonly { name: string; colour: string }[]; label: string }) {
  return (
    <div className="legend" aria-label={label}>
      {items.map((i) => (
        <span key={i.name}>
          <i style={{ background: i.colour }} />
          {i.name}
        </span>
      ))}
    </div>
  );
}

/** The role split of a usage figure as one bar; each part has its tooltip. */
export function RoleBar({ roles, total, width, tip }: { roles: Readonly<Record<string, number>>; total: number; width: number; tip: ReturnType<typeof useTip> }) {
  return (
    <div className="bar" style={{ width: `${Math.max(40, width)}px` }} role="img" aria-label={Object.entries(roles).map(([r, v]) => `${r} ${Math.round((v / Math.max(1, total)) * 100)}%`).join(", ")}>
      {Object.entries(roles).sort((a, b) => b[1] - a[1]).map(([r, v]) => (
        <span key={r} style={{ width: `${(v / Math.max(1, total)) * 100}%`, background: roleColour(r) }} {...tip.bind(<><b>{r}</b> {fmt(v)} ({Math.round((v / Math.max(1, total)) * 100)}%)</>)} />
      ))}
    </div>
  );
}
