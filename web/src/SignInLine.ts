import { createElement, type ReactElement } from "react";
import type { SignInNote } from "./api.ts";

/** The words for a sign-in address the page couldn't use. They are fixed: no part of the address is ever in them. */
const WORDS = {
  incomplete: "The sign-in address was incomplete; `braid board --url` prints a fresh one.",
  unchecked: "The new sign-in address couldn't be checked; open it again.",
} as const;

/** The one line under the header about the last sign-in address, or nothing. Plain `.ts`, so the tests can render it. */
export function SignInLine({ note }: { note: SignInNote }): ReactElement | null {
  if (note === null) {
    return null;
  }
  const parts = WORDS[note].split("`").map((part, i) => (i % 2 === 1 ? createElement("code", { key: i }, part) : part));
  return createElement("div", { role: "note", "aria-label": "Sign-in address", className: "border-b border-amber-300 bg-amber-50 px-5 py-2 text-xs text-amber-900" }, ...parts);
}
