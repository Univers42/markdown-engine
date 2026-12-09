// The code block of `codeFrames: true`: a figure with an optional title and one
// span per line, so lines can be highlighted, numbered and marked as added or
// removed. `highlighted` is the host highlighter's HTML for the whole block;
// without it the code is escaped.

import { parseCodeInfo } from "../codeInfo";
import { escapeHtml } from "../../renderCore";

export interface CodeFrameParts {
  lang: string;
  meta: string | undefined;
  value: string;
  highlighted: string | undefined;
  classPrefix: string;
  /** Escaped, space-prefixed: the caller's classes, then its other attributes. */
  extraClass: string;
  extraAttrs: string;
}

export function renderCodeFrame(parts: CodeFrameParts): string {
  const prefix = parts.classPrefix;
  const info = parseCodeInfo(parts.meta, parts.lang);
  const plain = parts.value.split("\n");
  const lines = parts.highlighted === undefined ? plain.map(escapeHtml) : splitHighlighted(parts.highlighted);
  const marked = markedLines(info.lines, lines.length);

  let code = "";
  for (let index = 0; index < lines.length; index++) {
    let cls = `${prefix}-code-line`;
    if (marked[index]) cls += ` ${prefix}-code-line-highlight`;
    if (info.diff) cls += diffClass(plain[index] ?? "", prefix);
    const number = info.showLineNumbers ? ` data-line="${info.startLine + index}"` : "";
    code += `${index > 0 ? "\n" : ""}<span class="${cls}"${number}>${lines[index]}</span>`;
  }

  const lang = parts.lang ? ` data-lang="${escapeHtml(parts.lang)}"` : "";
  const langClass = parts.lang ? ` class="language-${escapeHtml(parts.lang)}"` : "";
  const title = info.title === undefined ? "" : `<figcaption class="${prefix}-code-title">${escapeHtml(info.title)}</figcaption>\n`;
  const numbered = info.showLineNumbers ? ` class="${prefix}-code-numbered"` : "";
  return `<figure class="${prefix}-code${parts.extraClass}"${lang}${parts.extraAttrs}>\n${title}<pre${numbered}><code${langClass}>${code}</code></pre>\n</figure>`;
}

// One flag per line of the block: a range reaching past the end costs nothing.
function markedLines(ranges: [number, number][], count: number): boolean[] {
  const marked = new Array<boolean>(count).fill(false);
  for (const [first, last] of ranges) {
    for (let line = first; line <= Math.min(last, count); line++) marked[line - 1] = true;
  }
  return marked;
}

function diffClass(line: string, prefix: string): string {
  if (line.startsWith("+") && !line.startsWith("+++")) return ` ${prefix}-code-line-add`;
  if (line.startsWith("-") && !line.startsWith("---")) return ` ${prefix}-code-line-del`;
  return "";
}

const TAG = /<(\/?)([A-Za-z][\w-]*)[^<>]*>/g;

// A highlighter's span may run over several lines (a block comment): each line
// closes what is open at its end, and the next one reopens it.
function splitHighlighted(html: string): string[] {
  const open: { tag: string; name: string }[] = [];
  return html.split("\n").map((line) => {
    const before = open.map((entry) => entry.tag).join("");
    for (const match of line.matchAll(TAG)) {
      if (match[1]) open.pop();
      else if (!match[0].endsWith("/>")) open.push({ tag: match[0], name: match[2] });
    }
    let after = "";
    for (let index = open.length - 1; index >= 0; index--) after += `</${open[index].name}>`;
    return before + line + after;
  });
}
