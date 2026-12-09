/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   index.ts                                           :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/04/01 16:40:48 by dlesieur          #+#    #+#             */
/*   Updated: 2026/04/01 16:40:49 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

// ═══════════════════════════════════════════════════════════════════════════════
// @notion/markdown — standalone markdown library
// ═══════════════════════════════════════════════════════════════════════════════
//
// Architecture:
//   1. Parser: markdown string → AST (BlockNode[])
//   2. Renderers: AST → HTML string | React elements | ANSI terminal string
//   3. Shortcuts: block detection for the Notion-style block editor
//
// This library is framework-agnostic at its core. Only the React renderer
// depends on React. The parser, AST types, HTML renderer, and terminal
// renderer are fully standalone with zero external dependencies.
//
// Usage:
//   import { parse, renderHtml, renderTerminal } from './lib/markdown';
//   import { MarkdownView } from './lib/markdown/renderers/react';
//
//   // Parse
//   const ast = parse('# Hello\n\nSome **bold** text.');
//
//   // Render to HTML
//   const html = renderHtml(ast);
//
//   // Render to terminal
//   const ansi = renderTerminal(ast);
//
//   // Render in React
//   <MarkdownView markdown="# Hello" />
// ═══════════════════════════════════════════════════════════════════════════════

// ─── AST Types ───────────────────────────────────────────────────────────────
export type {
  BlockNode,
  InlineNode,
  ListItemNode,
  TaskItemNode,
  TableRowNode,
  TableCellNode,
  TableAlign,
  DefinitionItem,
} from "./ast";
export { isInlineNode, isBlockNode } from "./ast";

// ─── Parser ──────────────────────────────────────────────────────────────────
export { parse, parseInline } from "./parser";
export { parseDocument } from "./document";
export type { ParsedDocument } from "./document";
export type { Diagnostic, DiagnosticSeverity } from "./diagnostics";
export { lintBlocks } from "./lint";
export { formatDiagnostics, type FormatDiagnosticsOptions } from "./formatDiagnostics";

// ─── Renderers ───────────────────────────────────────────────────────────────
export { renderHtml } from "./renderers/html";
export type { HtmlRenderOptions } from "./renderers/html";

export { renderReact, MarkdownView } from "./renderers/react";
export type { ReactRenderOptions } from "./renderers/react";

export { renderTerminal } from "./renderers/terminal";
export type { TerminalRenderOptions } from "./renderers/terminal";

export {
  resolveIndexedMarkdownMode,
  resolveMarkdownMode,
  SourceMode,
  LivePreviewMode,
  ReadingMode,
} from "./renderers/renderMode";
export type {
  MarkdownModeResolver,
  MarkdownModeState,
  MarkdownViewMode,
} from "./renderers/renderMode";

// ─── Shortcuts (backwards compatible with old markdownEngine) ────────────────
export {
  detectBlockType,
  parseInlineMarkdown,
  parseMarkdownToBlocks,
  BLOCK_SHORTCUTS,
} from "./shortcuts";
export { renderInlineToReact } from "./shortcutsReact";
export type { BlockDetection } from "./shortcuts";
export { renderDocument, type RenderedDocument } from "./renderers/renderDocument";
export type { RenderContext, RenderOverride, RenderOverrides } from "./renderers/renderContext";
export { collectHeadings, type HeadingEntry } from "./headings";

/**
 * Rewrite a tree: children first, then the node. Return the node, a
 * replacement, or null to remove it. The input is never mutated.
 *
 * @example
 * import { mapBlocks, parse } from "markengine";
 * mapBlocks(parse("# A\n\ntext"), (node) => (node.type === "heading" ? { ...node, level: 2 } : node));
 */
export { mapBlocks, type BlockMapper } from "./mapBlocks";

/**
 * Render options with every documentation feature on: heading anchors and
 * attributes, unique ids, `[[toc]]`, footnote section, code frames, block
 * attributes and tabs. Style fences and raw HTML stay off. `overrides` win.
 *
 * @example
 * import { docsPreset, parse, renderHtml } from "markengine";
 * renderHtml(parse("[[toc]]\n\n## Install"), docsPreset({ highlight: myHighlighter }));
 */
export { docsPreset } from "./docsPreset";

/**
 * A transform that reads `{.class #id --property=value}` after a heading's text
 * onto the heading. Put it before `uniqueHeadingIds()`.
 *
 * @example
 * import { headingAttributes, parse, renderHtml } from "markengine";
 * renderHtml(parse("## Waterloo {.defeat}"), { transform: [headingAttributes()] });
 */
export { headingAttributes } from "./headings";

/**
 * A transform that leaves no two headings with the same id (`intro`, `intro-1`, …).
 *
 * @example
 * import { parse, renderHtml, uniqueHeadingIds } from "markengine";
 * renderHtml(parse("# Intro\n\n# Intro"), { transform: [uniqueHeadingIds()] });
 */
export { uniqueHeadingIds } from "./headings";

/**
 * A transform that replaces a `[[toc]]` or `[toc]` paragraph by a nested list
 * of links to the headings. Put it after `uniqueHeadingIds()`.
 *
 * @example
 * import { parse, renderHtml, tableOfContents, uniqueHeadingIds } from "markengine";
 * renderHtml(parse("[[toc]]\n\n## Install\n\n## Use"), {
 *   transform: [uniqueHeadingIds(), tableOfContents({ minLevel: 2, maxLevel: 3 })],
 *   headingAnchors: true,
 *   footnotes: "section",
 * });
 */
export { tableOfContents, type TableOfContentsOptions } from "./tableOfContents";

/**
 * Read a code fence's info string: title, highlighted line ranges, line
 * numbers and diff. Never throws.
 *
 * @example
 * import { parseCodeInfo } from "markengine";
 * parseCodeInfo('title="a.ts" {1,3-5} showLineNumbers');
 * // { title: "a.ts", lines: [[1, 1], [3, 5]], showLineNumbers: true, startLine: 1, diff: false }
 */
export { parseCodeInfo, type CodeInfo } from "./codeInfo";
