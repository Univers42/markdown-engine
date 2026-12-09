// The front matter a docs page uses: `key: value` lines with plain or quoted
// strings, numbers, booleans, `[a, b]` lists and `- item` lists under a key.
// ponytail: no nested maps or multi-line strings; the `yaml` package can take
// this function's place, with the same signature, once a page needs them.

export type FrontMatterValue = string | number | boolean | string[];
export type FrontMatter = Record<string, FrontMatterValue>;

/** Reads front matter text; throws, with the line, on a line it cannot read. */
export function parseFrontMatter(text: string): FrontMatter {
  const data: FrontMatter = {};
  let listKey: string | undefined;
  const lines = text.split("\n");
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index].trimEnd();
    if (line.trim() === "" || line.trimStart().startsWith("#")) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && listKey !== undefined) {
      (data[listKey] as string[]).push(String(scalar(item[1].trim())));
      continue;
    }
    const pair = /^([A-Za-z_][\w-]*)\s*:(.*)$/.exec(line);
    if (!pair) throw new Error(`front matter line ${index + 1}: expected "key: value", found "${line.trim()}"`);
    const raw = pair[2].trim();
    listKey = raw === "" ? pair[1] : undefined;
    data[pair[1]] = raw === "" ? [] : value(raw);
  }
  return data;
}

function value(raw: string): FrontMatterValue {
  if (raw.startsWith("[") && raw.endsWith("]")) {
    return raw.slice(1, -1).split(",").map((part) => String(scalar(part.trim()))).filter((part) => part !== "");
  }
  return scalar(raw);
}

function scalar(raw: string): string | number | boolean {
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) {
    try {
      return String(JSON.parse(raw));
    } catch {
      return raw.slice(1, -1);
    }
  }
  if (raw.length >= 2 && raw.startsWith("'") && raw.endsWith("'")) return raw.slice(1, -1).replaceAll("''", "'");
  if (raw === "true" || raw === "false") return raw === "true";
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}
