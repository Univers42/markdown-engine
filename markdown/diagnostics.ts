// Diagnostics — what the engine tells a caller instead of throwing or
// silently dropping content. `code` is stable and meant to be matched on;
// `message` is for a person. The shape keeps code/message/severity from
// src/types.ts ParseDiagnostic so the two can merge once nodes carry spans.

export type DiagnosticSeverity = "warning" | "error";

export interface Diagnostic {
  code: string;
  severity: DiagnosticSeverity;
  message: string;
  /** 1-based line in the normalised source, when the problem has one. */
  line?: number;
  hint?: string;
}

export function internalError(cause: unknown): Diagnostic {
  const detail = cause instanceof Error ? cause.message : String(cause);
  return {
    code: "internal-error",
    severity: "error",
    message: `The engine failed on this input: ${detail}`,
    hint: "The source is shown as plain text. Please report the input that caused this.",
  };
}
