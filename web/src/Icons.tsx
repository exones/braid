// The line icons of the card's action buttons on a phone (0170/D), where the words are hidden.
import type { ReactNode } from "react";

const Icon = ({ children }: { children: ReactNode }) => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
);

/** Into the line: a list with a plus. */
export const QueueIcon = () => <Icon><path d="M3 6h12M3 12h8M3 18h8M18 13v8M14 17h8" /></Icon>;
/** Out of the line: a list with a minus. */
export const UnqueueIcon = () => <Icon><path d="M3 6h12M3 12h8M3 18h8M14 17h8" /></Icon>;
/** To the backlog: an archive box. */
export const BacklogIcon = () => <Icon><path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4" /></Icon>;
/** Drop: a bin. */
export const DropIcon = () => <Icon><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" /></Icon>;
/** Back to the queue: a returning arrow. */
export const BackIcon = () => <Icon><path d="M9 14l-5-5 5-5M4 9h10a6 6 0 0 1 0 12h-3" /></Icon>;
/** Undo drop: a turning-back circle. */
export const UndoIcon = () => <Icon><path d="M4 12a8 8 0 1 0 2.3-5.7M4 4v5h5" /></Icon>;
/** Plan it: a pencil. */
export const PlanIcon = () => <Icon><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" /></Icon>;
