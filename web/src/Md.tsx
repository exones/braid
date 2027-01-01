import { gfmTableFromMarkdown } from "mdast-util-gfm-table";
import { gfmTable } from "micromark-extension-gfm-table";
import Markdown from "react-markdown";
import { BOLD } from "../../src/board/question-list.ts";

/** A line break before a line that opens with a bold label. */
const BEFORE_LABEL = new RegExp(`([^\\n])\\n(?=${BOLD})`, "g");

/** Reads tables, and nothing else of GitHub's Markdown: its `~` would strike out text like "~5 min, ~10 files". */
function tables(this: { data(): object }): undefined {
  const data = this.data() as { micromarkExtensions?: unknown[]; fromMarkdownExtensions?: unknown[] };
  (data.micromarkExtensions ??= []).push(gfmTable());
  (data.fromMarkdownExtensions ??= []).push(gfmTableFromMarkdown());
}

/** Briefs, reports and logs are Markdown; raw HTML in them is not rendered as HTML. */
export function Md({ text, empty }: { text: string | null; empty: string }) {
  if (text === null || text.trim() === "") {
    return <p className="text-slate-500">{empty}</p>;
  }
  return (
    <div className="md">
      <Markdown remarkPlugins={[tables]}>{text}</Markdown>
    </div>
  );
}

/** A request's context, its parts spaced: a line that opens with a bold label starts its own paragraph. */
export function ContextMd({ text }: { text: string }) {
  return (
    <div className="context">
      <Md text={text.replace(BEFORE_LABEL, "$1\n\n")} empty="" />
    </div>
  );
}

/** A request's context where the board shows it (a card, the details, the programme's panel), the forward's note beside it. */
export function ContextBox({ text, note }: { text: string | null | undefined; note?: string | null | undefined }) {
  if (text === null || text === undefined) {
    return null;
  }
  return (
    <div className="my-1 max-h-40 overflow-y-auto break-words rounded border border-slate-200 bg-white px-1.5 py-1 text-[12px] font-normal text-slate-700">
      <ContextMd text={text} />
      {note !== null && note !== undefined && <div className="mt-1 text-[11px] text-slate-500">The PM's note: {note}</div>}
    </div>
  );
}