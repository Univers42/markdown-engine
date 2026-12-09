// Input boundary — what the parser accepts when a caller hands it anything.
//
// `coerceMarkdownInput` only makes a non-string safe to parse; it never edits a
// string, so parse() keeps producing what it always did. The full normalising
// (BOM, line endings, NUL) is for parseDocument, the entry point that reports
// what it did instead of throwing.

export function coerceMarkdownInput(input: unknown): string {
  if (typeof input === "string") return input;
  if (input === null || input === undefined) return "";
  return String(input);
}

const BOM = "\uFEFF";

export function normalizeMarkdownInput(input: unknown): string {
  const text = coerceMarkdownInput(input);
  const body = text.startsWith(BOM) ? text.slice(1) : text;
  return body.replaceAll("\r\n", "\n").replaceAll("\r", "\n").replaceAll("\0", "\uFFFD");
}
