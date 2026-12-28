// On the phone only the chosen view is drawn (0218), so the other one's components are gone: what the user chose in them
// is kept here and read back when the view is drawn again. A wide screen reads nothing back: it behaves as before.
import { useState } from "react";
import { isPhone } from "./waits.ts";

const kept = new Map<string, unknown>();

/** `useState` whose value outlives the component on the phone. `key` names the thing, the same after the component is drawn again. */
export function useKept<T>(key: string, initial: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (isPhone() && kept.has(key) ? (kept.get(key) as T) : initial));
  // Stored at once, not in an effect: a send that ends while its view isn't drawn still says so.
  return [value, (next) => {
    kept.set(key, next);
    setValue(next);
  }];
}
