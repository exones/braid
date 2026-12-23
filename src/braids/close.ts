// Closing a programme (0086/G, brief 0086 "Closing a programme"): finishing a programme is the user's act. The close is a request on
// `braid-requests` for `pm/<slug>` with the key `programme-close`, answered "Close": the answer event holds who and when, so there is no
// new store. The PM asks it once when every row is done (`braid ask pm/<slug> "<programme> is finished: close it?" --key programme-close
// --option Close --option "Not yet"`); the card's Close button and `braid programme close <slug>` answer that question, or open and answer
// one when none is open. An older plan's own `state: done` still reads as finished (src/board/programme.ts).
import { changed, closing, endRequest, endRequestAsync, loadRecord, loadRecordAsync, programmeOf, recordEnded, recordEndedAsync, type Ending, type NewRequest, type Request, type RequestEvent, type Who } from "./requests.js";

/** The key of the PM's close question, and of the request `braid programme close` records. */
export const CLOSE_KEY = "programme-close";
/** The answer that closes. */
export const CLOSE_ANSWER = "Close";

/** Whether an answer is Close: the option as `braid answer` stores it (`A. Close`) or typed. */
const closes = (text: string | undefined): boolean => (text ?? "").replace(/^\s*[A-D][.)]\s*/i, "").trim().toLowerCase() === CLOSE_ANSWER.toLowerCase();

const isClose = (r: Pick<Request, "id" | "key">, slug?: string): boolean => r.key === CLOSE_KEY && (slug === undefined ? programmeOf(r.id) !== null : r.id === `pm/${slug}`);

/** Who closed a programme and when: the newest answer of its close request, so changing Close to Not yet reopens it (0194/B; a record closed twice before answers could be changed reads as it did); null when it has none (or the answer is Not yet). */
export function closedBy(slug: string, requests: readonly Request[]): { readonly by: Who; readonly at: string } | null {
  const answers = requests.flatMap((r) => {
    const given = r.state !== "answered" || !isClose(r, slug) ? [] : changed(r) ? [closing(r)] : r.events.filter((e) => e.event === "answered");
    return given.filter((e) => e !== null && closes(e.text)) as RequestEvent[];
  });
  const first = answers.sort((a, b) => (a.at < b.at ? -1 : 1))[0];
  return first === undefined ? null : { by: first.by, at: first.at };
}

/** The programme's open close question, if the PM asked one. */
export const openClose = (slug: string, requests: readonly Request[]): Request | undefined => requests.find((r) => r.state === "open" && isClose(r, slug));

const closeRequestOf = (slug: string, at: Date, thread: string | null): NewRequest => ({ id: `pm/${slug}`, by: "pm", kind: "decision", text: `${slug} is finished: close it?`, options: [CLOSE_ANSWER, "Not yet"], key: CLOSE_KEY, at: at.toISOString(), thread, to: "user" });
const answerOf = (by: "user" | "pm", at: Date): Ending => ({ state: "answered", who: by, text: CLOSE_ANSWER, at: at.toISOString() });

/** What a close does: answer the open close question, or record a new request already answered. */
export type CloseStep = { readonly kind: "answer"; readonly code: string } | { readonly kind: "record" };

/** The step a close takes now, or the refusal (already closed). */
export function closeStep(slug: string, requests: readonly Request[]): CloseStep {
  const done = closedBy(slug, requests);
  if (done !== null) {
    throw new Error(`${slug} is already closed (by ${done.by} at ${done.at}); nothing changed`);
  }
  const question = openClose(slug, requests);
  return question === undefined ? { kind: "record" } : { kind: "answer", code: question.code };
}

const gone = (slug: string, code: string): Error => new Error(`${slug}: the close question ${code} was closed by someone else meanwhile; read the programme again; nothing changed`);

/**
 * Records the close of `slug` by `by`: the open close question is answered "Close"; with none open, a request is written already
 * answered (the PM's, for the user), in one write. A programme already closed is refused with who and when. `thread`: the PM's thread.
 */
export function closeProgramme(root: string, slug: string, by: "user" | "pm", at: Date, thread: string | null): { readonly code: string; readonly opened: boolean; readonly warning: string | null } {
  const step = closeStep(slug, loadRecord(root).requests);
  if (step.kind === "record") {
    return { ...recordEnded(root, closeRequestOf(slug, at, thread), answerOf(by, at)), opened: true };
  }
  const ended = endRequest(root, step.code, answerOf(by, at));
  if (ended === null || !ended.ended) {
    throw gone(slug, step.code);
  }
  return { code: step.code, opened: false, warning: ended.warning };
}

/** `closeProgramme` for the board: the same, without blocking the process. */
export async function closeProgrammeAsync(root: string, slug: string, by: "user" | "pm", at: Date, thread: string | null): Promise<{ readonly code: string; readonly opened: boolean; readonly warning: string | null }> {
  const step = closeStep(slug, (await loadRecordAsync(root)).requests);
  if (step.kind === "record") {
    return { ...(await recordEndedAsync(root, closeRequestOf(slug, at, thread), answerOf(by, at))), opened: true };
  }
  const ended = await endRequestAsync(root, step.code, answerOf(by, at));
  if (ended === null || !ended.ended) {
    throw gone(slug, step.code);
  }
  return { code: step.code, opened: false, warning: ended.warning };
}
