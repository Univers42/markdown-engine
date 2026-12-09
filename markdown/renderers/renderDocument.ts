// renderDocument — the rendering that answers instead of throwing: the HTML,
// what went wrong while producing it, and the document's headings.

import type { BlockNode } from "../ast";
import type { Diagnostic } from "../diagnostics";
import { collectHeadings, type HeadingEntry } from "../headings";
import { renderHtmlGuarded, type HtmlRenderOptions } from "./html";

export interface RenderedDocument {
  html: string;
  diagnostics: Diagnostic[];
  /** Collected after the transforms ran. */
  headings: HeadingEntry[];
}

export function renderDocument(blocks: BlockNode[], options?: HtmlRenderOptions): RenderedDocument {
  const diagnostics: Diagnostic[] = [];
  try {
    const rendered = renderHtmlGuarded(blocks, options, diagnostics);
    return { html: rendered.html, diagnostics, headings: collectHeadings(rendered.blocks) };
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    diagnostics.push({ code: "render-error", severity: "error", message: `Rendering failed: ${detail}` });
    return { html: "", diagnostics, headings: [] };
  }
}
