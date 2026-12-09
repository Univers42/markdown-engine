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
  /** The document's front matter: its text, and `data` from the `frontMatter` hook. */
  frontMatter?: { text: string; data: unknown };
}

export function renderDocument(blocks: BlockNode[], options?: HtmlRenderOptions): RenderedDocument {
  const diagnostics: Diagnostic[] = [];
  try {
    const rendered = renderHtmlGuarded(blocks, options, diagnostics);
    const out: RenderedDocument = { html: rendered.html, diagnostics, headings: collectHeadings(rendered.blocks) };
    const front = Array.isArray(blocks) ? blocks.find((block) => block?.type === "front_matter") : undefined;
    if (front?.type === "front_matter") out.frontMatter = { text: front.value, data: readFrontMatter(front.value, options, diagnostics) };
    return out;
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    diagnostics.push({ code: "render-error", severity: "error", message: `Rendering failed: ${detail}` });
    return { html: "", diagnostics, headings: [] };
  }
}

function readFrontMatter(text: string, options: HtmlRenderOptions | undefined, diagnostics: Diagnostic[]): unknown {
  const read = options?.frontMatter;
  if (typeof read !== "function") return undefined;
  try {
    return read(text);
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    diagnostics.push({ code: "render-error", severity: "error", message: `The front matter hook failed, so the page has no data: ${detail}`, line: 1 });
    return undefined;
  }
}
