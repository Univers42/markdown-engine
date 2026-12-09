// formatDiagnostics — diagnostics as text for a terminal or a CI log.
//
//   docs/intro.md:12: warning duplicate-heading-id: This heading id …
//      12 | ## Setup
//           hint: Give one of them an explicit id
//
// Lines are those of the normalised source, which is what parseDocument
// numbers. No colour: the caller's logger decides that.

import type { Diagnostic } from "./diagnostics";
import { normalizeMarkdownInput } from "./input";

const MAX_QUOTED_CHARS = 160;
const GUTTER_WIDTH = 5;
const HINT_INDENT = " ".repeat(GUTTER_WIDTH + 3);
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F\u2028\u2029]/g;

export interface FormatDiagnosticsOptions {
  /** Shown before each entry. Default `<input>`. */
  file?: string;
}

export function formatDiagnostics(
  diagnostics: Diagnostic[],
  source: string,
  options?: FormatDiagnosticsOptions,
): string {
  const file = printable(options?.file ?? "<input>");
  let lines: string[] | undefined;
  const entries: string[] = [];
  for (const diagnostic of diagnostics) {
    const line = validLine(diagnostic.line);
    const where = line === undefined ? file : `${file}:${line}`;
    const out = [`${where}: ${diagnostic.severity} ${diagnostic.code}: ${printable(diagnostic.message)}`];
    if (line !== undefined) {
      lines ??= sourceLines(source);
      const quoted = lines[line - 1];
      if (quoted !== undefined) {
        out.push(`${String(line).padStart(GUTTER_WIDTH)} | ${printable(quoted.slice(0, MAX_QUOTED_CHARS))}`);
      }
    }
    if (diagnostic.hint) out.push(`${HINT_INDENT}hint: ${printable(diagnostic.hint)}`);
    entries.push(out.join("\n"));
  }
  return entries.join("\n\n");
}

function validLine(line: number | undefined): number | undefined {
  return line !== undefined && Number.isInteger(line) && line >= 1 ? line : undefined;
}

function sourceLines(source: string): string[] {
  try {
    return normalizeMarkdownInput(source).split("\n");
  } catch {
    return [];
  }
}

// A control character in a log line can move the cursor or forge a new line.
function printable(text: string): string {
  return String(text).replace(CONTROL_CHARS, "\uFFFD");
}
