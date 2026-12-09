// parseDocument — the entry point that cannot throw.
//
// parse() is the fast path and keeps its contract. This wrapper takes any
// value, normalises it, and turns every failure into a diagnostic plus the
// best document it can still give: the author's text is never lost.

import type { BlockNode } from "./ast";
import { internalError, type Diagnostic } from "./diagnostics";
import { MAX_SUBSET_INPUT_BYTES, exceedsUtf8Bytes } from "./htmlSubset/session";
import { normalizeMarkdownInput } from "./input";
import { lintBlocks } from "./lint";
import { collectParseWarnings } from "./parseWarnings";
import { parse, type RichParseOptions } from "./parser";

export interface ParsedDocument {
  blocks: BlockNode[];
  diagnostics: Diagnostic[];
}

export function parseDocument(input: unknown, options?: RichParseOptions): ParsedDocument {
  let source = "";
  try {
    source = normalizeMarkdownInput(input);
  } catch (cause) {
    return { blocks: [], diagnostics: [internalError(cause)] };
  }
  const diagnostics: Diagnostic[] = [];
  try {
    const parseOptions = { ...withinSubsetLimit(source, options, diagnostics), positions: true };
    const { result: blocks, warnings } = collectParseWarnings(() => parse(source, parseOptions));
    diagnostics.push(...warnings, ...lintBlocks(blocks));
    return { blocks, diagnostics: diagnostics.sort((a, b) => (a.line ?? 0) - (b.line ?? 0)) };
  } catch (cause) {
    diagnostics.push(internalError(cause));
    return { blocks: sourceAsText(source), diagnostics };
  }
}

// parse() answers an oversize htmlSubset input with an empty document. Here
// the document is parsed without the subset, and the caller is told.
function withinSubsetLimit(
  source: string,
  options: RichParseOptions | undefined,
  diagnostics: Diagnostic[],
): RichParseOptions | undefined {
  if (!options?.htmlSubset || !exceedsUtf8Bytes(source, MAX_SUBSET_INPUT_BYTES)) return options;
  diagnostics.push({
    code: "input-too-large",
    severity: "warning",
    message: `The document is over ${MAX_SUBSET_INPUT_BYTES / 1024} KB, so its HTML tags were not interpreted.`,
    hint: "Split the document, or parse it without the htmlSubset option.",
  });
  return { ...options, htmlSubset: false };
}

function sourceAsText(source: string): BlockNode[] {
  if (source === "") return [];
  return [{ type: "paragraph", children: [{ type: "text", value: source }] }];
}
