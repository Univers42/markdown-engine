// Parser-side warnings: recoveries the parser makes silently under parse()
// and reports under parseDocument().
//
// The collector is a module slot, installed for one synchronous parse (the
// pattern of setInlineRefDefinitions). With no collector every call below is
// one null check, so parse() pays nothing.
//
// Caveat: an inline warning has no line of its own. It takes the first line of
// the innermost block that finished parsing after it was raised, which for a
// long paragraph is the paragraph's first line, not the line of the link.

import type { Diagnostic } from "./diagnostics";

interface Collector {
  out: Diagnostic[];
  /** Raised by inline parsing, waiting for the enclosing block's line. */
  unplaced: Diagnostic[];
  nestingCapped: boolean;
}

let collector: Collector | null = null;

/** Runs `parse` with a collector installed; returns what it raised. */
export function collectParseWarnings<T>(parse: () => T): { result: T; warnings: Diagnostic[] } {
  const outer = collector;
  const own: Collector = { out: [], unplaced: [], nestingCapped: false };
  collector = own;
  try {
    const result = parse();
    return { result, warnings: [...own.out, ...own.unplaced] };
  } finally {
    collector = outer;
  }
}

export function parseWarningsActive(): boolean {
  return collector !== null;
}

/** `line` undefined: the warning waits for placeParseWarnings. */
export function warnParse(code: string, message: string, line: number | undefined, hint?: string): void {
  if (!collector) return;
  const diagnostic: Diagnostic = { code, severity: "warning", message };
  if (line !== undefined) diagnostic.line = line;
  if (hint !== undefined) diagnostic.hint = hint;
  if (line !== undefined) {
    collector.out.push(diagnostic);
    return;
  }
  // A matcher retried at the same spot must not report twice.
  if (!collector.unplaced.some((known) => known.code === code && known.message === message)) {
    collector.unplaced.push(diagnostic);
  }
}

/** The nesting budget ran out: reported once per document. */
export function warnNestingCapped(line: number | undefined): void {
  if (!collector || collector.nestingCapped) return;
  collector.nestingCapped = true;
  warnParse(
    "nesting-capped",
    "This content is nested too deeply, so its innermost part is shown as plain text.",
    line,
    "Flatten the structure: fewer levels of quotes, lists or containers.",
  );
}

/** Gives the waiting inline warnings the line of the block that just finished. */
export function placeParseWarnings(line: number | undefined): void {
  if (!collector || collector.unplaced.length === 0) return;
  for (const diagnostic of collector.unplaced) {
    if (line !== undefined) diagnostic.line = line;
    collector.out.push(diagnostic);
  }
  collector.unplaced = [];
}
