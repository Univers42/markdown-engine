// parseCodeInfo: what a code fence says after its language:
//
//   ```ts title="src/a.ts" {1,3-5} showLineNumbers=10 diff
//
// Unknown words are ignored and nothing throws. The input is cut at 1024
// characters, which bounds the scan whatever it holds.

export interface CodeInfo {
  title: string | undefined;
  /** Inclusive 1-based line ranges to highlight, in the order written; 64 at most. */
  lines: [number, number][];
  showLineNumbers: boolean;
  /** Number of the first line when numbers are shown. */
  startLine: number;
  /** Lines starting with `+` or `-` are additions and removals. */
  diff: boolean;
}

const MAX_INFO = 1024;
const MAX_RANGES = 64;
const TOKEN = /\{([^{}]*)\}|([A-Za-z][\w-]*)(?:=(?:"([^"]*)"|'([^']*)'|(\S*)))?|\S/g;
const RANGE = /^\s*(\d{1,6})\s*(?:-\s*(\d{1,6})\s*)?$/;

export function parseCodeInfo(meta: string | undefined, lang?: string): CodeInfo {
  const info: CodeInfo = {
    title: undefined,
    lines: [],
    showLineNumbers: false,
    startLine: 1,
    diff: typeof lang === "string" && lang.toLowerCase() === "diff",
  };
  if (typeof meta !== "string") return info;
  for (const match of meta.slice(0, MAX_INFO).matchAll(TOKEN)) {
    if (match[1] !== undefined) addRanges(info.lines, match[1]);
    else if (match[2] !== undefined) applyWord(info, match[2], match[3] ?? match[4] ?? match[5]);
  }
  return info;
}

function addRanges(lines: [number, number][], list: string): void {
  for (const part of list.split(",")) {
    if (lines.length >= MAX_RANGES) return;
    const range = RANGE.exec(part);
    if (range === null) continue;
    const first = Number(range[1]);
    const last = range[2] === undefined ? first : Number(range[2]);
    if (first >= 1 && last >= 1) lines.push([Math.min(first, last), Math.max(first, last)]);
  }
}

function applyWord(info: CodeInfo, word: string, value: string | undefined): void {
  if (word === "title") {
    if (value) info.title = value;
  } else if (word === "showLineNumbers") {
    info.showLineNumbers = true;
    if (value !== undefined && /^\d{1,6}$/.test(value)) info.startLine = Number(value);
  } else if (word === "diff" && value === undefined) {
    info.diff = true;
  }
}
