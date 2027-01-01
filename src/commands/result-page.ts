// The result page of `braid deliver`: a few lines of Markdown made into one HTML page with the same look everywhere. Its visible outline
// makes it stand out in a chat. The page is one file: pictures and clips are put into it, so it also shows where local files can't be read.
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, isAbsolute, resolve } from "node:path";

const IMAGE_TYPES: Readonly<Record<string, string>> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };
/** A short recording, shown with its play button. */
const CLIP_TYPES: Readonly<Record<string, string>> = { ".mp4": "video/mp4", ".webm": "video/webm" };
/** A bigger picture is named instead of shown. */
const IMAGE_MAX = 5 * 1024 * 1024;
const CLIP_MAX = 10 * 1024 * 1024;

const escape = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The picture or clip as the page holds it, or its words when it can't be read. */
function picture(alt: string, target: string, folder: string): string {
  const clip = CLIP_TYPES[extname(target).toLowerCase()];
  const shown = (src: string): string => (clip === undefined ? `<img src="${src}" alt="${alt}">` : `<video src="${src}" aria-label="${alt}" controls muted playsinline></video>`);
  if (/^https:\/\//.test(target)) {
    return shown(target);
  }
  const file = isAbsolute(target) ? target : resolve(folder, target);
  const type = IMAGE_TYPES[extname(file).toLowerCase()] ?? clip;
  return type === undefined || !existsSync(file) || statSync(file).size > (clip === undefined ? IMAGE_MAX : CLIP_MAX)
    ? `<em>${alt === "" ? "picture" : alt} (not shown: ${type === undefined ? "no picture or clip" : existsSync(file) ? `larger than ${clip === undefined ? 5 : 10} MB` : "file not found"})</em>`
    : shown(`data:${type};base64,${readFileSync(file).toString("base64")}`);
}

/** Bold, code, links and pictures of one line; everything else is text. */
function inline(text: string, folder: string): string {
  return text
    .split(/(`[^`]+`)/)
    .map((part) =>
      /^`[^`]+`$/.test(part)
        ? `<code>${escape(part.slice(1, -1))}</code>`
        : escape(part)
            .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt: string, target: string) => picture(alt, target.replace(/&amp;/g, "&"), folder))
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2">$1</a>')
            .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2">$2</a>')
            .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>"),
    )
    .join("");
}

/** The blocks a summary uses: headings, paragraphs, lists, tables and code. */
export function htmlOf(markdown: string, folder: string): string {
  const out: string[] = [];
  let open: "ul" | "ol" | "p" | "table" | null = null;
  const close = (): void => {
    if (open !== null) {
      out.push(`</${open}>`);
    }
    open = null;
  };
  const into = (block: NonNullable<typeof open>): void => {
    if (open !== block) {
      close();
      out.push(`<${block}>`);
      open = block;
    }
  };
  const lines = markdown.replace(/^﻿/, "").split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^\s*```/.test(line)) {
      close();
      const code: string[] = [];
      for (i++; i < lines.length && !/^\s*```/.test(lines[i] ?? ""); i++) {
        code.push(lines[i] ?? "");
      }
      out.push(`<pre><code>${escape(code.join("\n"))}</code></pre>`);
      continue;
    }
    const heading = /^(#{1,4})\s+(.+?)\s*$/.exec(line);
    const item = /^\s*(?:[-*]|(\d+)\.)\s+(.*)$/.exec(line);
    if (line.trim() === "") {
      close();
    } else if (heading !== null) {
      close();
      const level = Math.min((heading[1] ?? "").length, 3);
      out.push(`<h${level}>${inline(heading[2] ?? "", folder)}</h${level}>`);
    } else if (item !== null) {
      into(item[1] === undefined ? "ul" : "ol");
      out.push(`<li>${inline(item[2] ?? "", folder)}</li>`);
    } else if (/^\s*\|.*\|\s*$/.test(line)) {
      // The line of dashes under a table's head holds nothing.
      if (!/^[\s|:-]+$/.test(line)) {
        const head = open !== "table";
        into("table");
        const cell = head ? "th" : "td";
        out.push(`<tr>${line.trim().slice(1, -1).split("|").map((c) => `<${cell}>${inline(c.trim(), folder)}</${cell}>`).join("")}</tr>`);
      }
    } else if (open === "ul" || open === "ol") {
      // A list item's next line belongs to it.
      out[out.length - 1] = (out.at(-1) ?? "").replace(/<\/li>$/, ` ${inline(line.trim(), folder)}</li>`);
    } else {
      into("p");
      out.push(inline(line.trim(), folder));
    }
  }
  close();
  return out.join("\n");
}

const STYLE = `
:root { color-scheme: light dark; --ink: #1d2430; --soft: #5c6675; --line: #3b6fd4; --back: #ffffff; --tint: #f3f6fb; }
@media (prefers-color-scheme: dark) { :root { --ink: #e8ebf0; --soft: #a3adbb; --line: #7aa2f7; --back: #171b22; --tint: #212733; } }
* { box-sizing: border-box; }
body { margin: 0; padding: 12px; font: 16px/1.55 system-ui, sans-serif; color: var(--ink); background: transparent; }
main { max-width: 760px; margin: 0 auto; padding: 22px 26px; border: 3px solid var(--line); border-radius: 18px; background: var(--back); overflow-wrap: anywhere; }
header { color: var(--soft); font-size: 14px; }
h1 { font-size: 23px; line-height: 1.25; margin: 4px 0 14px; }
h2 { font-size: 18px; margin: 22px 0 6px; }
h3 { font-size: 16px; margin: 16px 0 4px; }
p, ul, ol { margin: 8px 0; }
ul, ol { padding-left: 22px; }
img, video { display: block; max-width: 100%; margin: 12px 0; border-radius: 10px; border: 1px solid var(--tint); }
code { background: var(--tint); border-radius: 5px; padding: 1px 5px; font-size: 14px; }
pre { background: var(--tint); border-radius: 10px; padding: 12px; overflow-x: auto; }
pre code { padding: 0; }
table { border-collapse: collapse; width: 100%; margin: 10px 0; }
th, td { text-align: left; vertical-align: top; padding: 6px 10px 6px 0; border-bottom: 1px solid var(--tint); }
a { color: var(--line); }
footer { margin-top: 18px; color: var(--soft); font-size: 14px; }
`;

export interface ResultPage {
  readonly id: string;
  readonly title: string;
  readonly markdown: string;
  /** Where the summary's relative pictures are. */
  readonly folder: string;
  /** What waits now, the last line of the page. */
  readonly foot: string;
}

/** The whole page. A summary that starts with its own heading keeps it; else the item's title is the heading. */
export function resultPage(p: ResultPage): string {
  const own = /^\s*#\s/.test(p.markdown.replace(/^﻿/, ""));
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(`${p.id} ${p.title}`)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header>${escape(own ? `${p.id} ${p.title}` : p.id)}</header>
${own ? "" : `<h1>${escape(p.title)}</h1>\n`}${htmlOf(p.markdown, p.folder)}
<footer>${inline(p.foot, p.folder)}</footer>
</main>
</body>
</html>
`;
}
