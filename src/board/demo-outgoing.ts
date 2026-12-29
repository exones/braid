// The demo board's outgoing list (0204/B): one click on its way, one that fails and one that came back, against the demo's own questions,
// and a move, a Hold, a refused Queue and a Hold with a note on its cards (0204/C), so that the Outgoing line, its list and the cards can be seen. Nothing is written; Retry now, Take back and Close change only this list.
import type { Good } from "./feed.js";
import type { Outgoing, OutgoingRow } from "./outgoing.js";

const NONE = { recorded: false, pushed: false, told: false };

export function demoOutgoing(started: Date = new Date()): Outgoing {
  const ago = (seconds: number): string => new Date(started.getTime() - seconds * 1000).toISOString();
  const gone = new Set<string>();
  const retried = new Set<string>();
  const rows = (good: Good | undefined): OutgoingRow[] => {
    const questions = good?.board.questions ?? [];
    const open = questions.find((q) => q.id === "0004/B" && q.kind === "question" && q.options.length > 1);
    const other = questions.find((q) => q.id === "0007");
    const done = (good?.board.decided ?? []).find((d) => d.id === "0009");
    const row = (o: Pick<OutgoingRow, "id" | "action" | "body" | "label"> & Partial<OutgoingRow>): OutgoingRow => ({ at: ago(12), tries: 1, lastTry: ago(10), error: null, state: "waiting", steps: NONE, back: false, ...o });
    const all: OutgoingRow[] = [
      ...(open === undefined
        ? []
        : [row({ id: "c-00000000d001", action: "answer", body: { handle: open.handle, text: "A" }, label: `Answer to ${open.id}: A`, at: ago(95), tries: 3, lastTry: ago(20), error: "can't reach origin: the connection timed out", state: "failing", back: true })]),
      row({ id: "c-00000000d002", action: "answer", body: { handle: other?.handle ?? "q-0000", text: "A" }, label: `Answer to ${other?.id ?? "0007"}: A, approve the plan as it is`, at: ago(40), tries: 2, lastTry: ago(8), error: "git push failed: rejected", state: "failing", steps: { ...NONE, recorded: true } }),
      row({ id: "c-00000000d003", action: "snooze", body: { handle: "q-0000", until: ago(-86_400) }, label: "Snooze 0035 until tomorrow" }),
      ...(done === undefined
        ? []
        : [row({ id: "c-00000000d004", action: "answer", body: { handle: done.handle, text: "No, gross totals." }, label: `Answer to ${done.id}: No, gross totals.`, at: ago(60), error: `${done.id} is already answered by the PM at ${ago(80)}: Yes, net of refunds.`, state: "refused", back: true })]),
      row({ id: "c-00000000d005", action: "queue", body: { id: "0036", at: 3 }, label: "Queue 0036 at position 3", at: ago(9) }),
      row({ id: "c-00000000d006", action: "hold", body: { braid: "0001", words: "Freeze for the T3 restart: nothing may write" }, label: "Hold 0001", at: ago(170), lastTry: ago(3), error: "not told yet: T3 didn't take the text for 1 of 5 agents", steps: { ...NONE, recorded: true, pushed: true } }),
      row({ id: "c-00000000d007", action: "queue", body: { id: "0012" }, label: "Queue 0012", at: ago(30), error: "0012 is in the rows of pm/inbox-sweep and pm/ios-beta", state: "refused", back: true }),
      row({ id: "c-00000000d008", action: "hold", body: { braid: "0009", words: "Freeze for the T3 restart" }, label: "Hold 0009", at: ago(65), state: "noted", note: "GitHub didn't answer for 0009: held as if open", steps: { recorded: true, pushed: true, told: true } }),
      // A Merge and a Start T3 has taken, and a Start whose reply was lost (0204/D): on their cards, not in the list unless the user is needed.
      row({ id: "c-00000000d009", action: "merge", body: { id: "0010/A", head: "0000013".padEnd(40, "0"), pr: 19 }, label: "Merge PR #19", at: ago(120), ask: { sent: true, at: ago(118), pr: 19, thread: "demo-coordinator", link: null } }),
      row({ id: "c-00000000d010", action: "start", body: { id: "0037" }, label: "Start 0037", at: ago(50), ask: { sent: true, at: ago(45), thread: "demo-co-0037", link: null } }),
      row({ id: "c-00000000d011", action: "start", body: { id: "0035" }, label: "Start 0035", at: ago(200), error: null, ask: {}, unsure: true }),
    ];
    return all.filter((o) => !gone.has(o.id)).map((o) => (retried.has(o.id) ? { ...o, error: null, state: "waiting", lastTry: new Date().toISOString() } : o));
  };
  return {
    save: (_action, _body, id) => Promise.resolve(String(id)),
    rows,
    over: (good) => good,
    going: () => [],
    landed: () => [],
    retry: async (id) => void retried.add(id),
    takeBack: async (id) => void gone.add(id),
    close: async (id) => void gone.add(id),
    start: () => {},
    stop: async () => {},
  };
}
