// A button's hint (0170/D): a tooltip on hover and focus, and on touch after a long press, which then doesn't press the button.
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Tooltip } from "radix-ui";

/** How long a finger rests before the hint shows, and how long it stays after the finger lifts. */
export const PRESS_MS = 500;
export const SHOWN_MS = 2000;

interface Timers {
  readonly set: (f: () => void, ms: number) => unknown;
  readonly clear: (t: unknown) => void;
}
const real: Timers = { set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t as number) };

/** The long press of one button: `show` turns the hint on and off; `swallow` says whether the click that follows was the press's end. */
export function longPress(show: (on: boolean) => void, timers: Timers = real) {
  let wait: unknown;
  let gone: unknown;
  let fired = false;
  return {
    down(pointer: string) {
      timers.clear(wait);
      timers.clear(gone);
      fired = false;
      if (pointer !== "mouse") {
        show(false);
        wait = timers.set(() => {
          fired = true;
          show(true);
        }, PRESS_MS);
      }
    },
    up() {
      timers.clear(wait);
      if (fired) {
        gone = timers.set(() => show(false), SHOWN_MS);
      }
    },
    cancel() {
      timers.clear(wait);
      timers.clear(gone);
      fired = false;
      show(false);
    },
    swallow() {
      const was = fired;
      fired = false;
      return was;
    },
  };
}

/** `children` (one button) with `tip` as its hint. */
export function Hinted({ tip, children }: { tip: ReactNode; children: ReactElement }) {
  const [over, setOver] = useState(false);
  const [held, setHeld] = useState(false);
  const press = useRef<ReturnType<typeof longPress>>(null);
  press.current ??= longPress(setHeld);
  useEffect(() => () => press.current?.cancel(), []);
  return (
    <Tooltip.Root open={held || over} onOpenChange={setOver}>
      <Tooltip.Trigger
        asChild
        onPointerDown={(e) => press.current?.down(e.pointerType)}
        onPointerUp={() => press.current?.up()}
        onPointerCancel={() => press.current?.cancel()}
        onContextMenu={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (press.current?.swallow() === true) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className="select-none [-webkit-touch-callout:none]"
      >
        {children}
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content sideOffset={4} className="z-[60] max-w-[80vw] rounded bg-slate-800 px-2 py-1 text-xs text-white">{tip}</Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
