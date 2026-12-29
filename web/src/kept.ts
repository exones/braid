// On the phone only the chosen view is drawn (0218), so the other one's components are gone. What the user chose in them is
// kept here, and read back when the view or the window's width draws them again. A component the user closed and opened
// anew starts fresh, as it always did.
import { createContext, useContext, useEffect, useRef, useState } from "react";

const kept = new Map<string, unknown>();
/** The mounted holder of each key: a send that began before its view was taken out still reaches the one drawn since. */
const mounted = new Map<string, (value: unknown) => void>();

/** True while a view or width change draws a side again: what mounts in it reads its values back. */
export const KeptBack = createContext(false);

/** Which of the page's two sides this render draws again after the view or the width had taken them out. */
export function useDrawnAgain(questions: boolean, board: boolean): { readonly questions: boolean; readonly board: boolean } {
  const out = useRef({ questions: false, board: false });
  const again = { questions: questions && out.current.questions, board: board && out.current.board };
  useEffect(() => {
    out.current = { questions: !questions, board: !board };
  });
  return again;
}

/** `useState` whose value outlives the component across a view or width change. `key` names the thing, the same when drawn again. */
export function useKept<T>(key: string, initial: T): [T, (next: T) => void] {
  const back = useContext(KeptBack);
  const [value, setValue] = useState<T>(() => {
    const first = back && kept.has(key) ? (kept.get(key) as T) : initial;
    kept.set(key, first);
    return first;
  });
  useEffect(() => {
    mounted.set(key, setValue as (value: unknown) => void);
    return () => void mounted.delete(key);
  }, [key]);
  // Stored at once, not in an effect: a send that ends while its view isn't drawn still says so.
  return [value, (next) => {
    kept.set(key, next);
    setValue(next);
    mounted.get(key)?.(next);
  }];
}
