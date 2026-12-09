/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   index.ts                                           :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/18 21:19:17 by dlesieur          #+#    #+#             */
/*   Updated: 2026/05/18 21:19:17 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

/**
 * Canonical rich Markdown AST node types.
 *
 * @example
 * ```ts
 * import type { BlockNode, InlineNode } from "markengine";
 * const inline: InlineNode = { type: "text", value: "Hello" };
 * const block: BlockNode = { type: "paragraph", children: [inline] };
 * ```
 */
export type {
  BlockNode,
  DefinitionItem,
  HtmlElementNode,
  HtmlElementShape,
  InlineNode,
  ListItemNode,
  TableAlign,
  TableCellNode,
  TableRowNode,
  TaskItemNode,
} from "./markdown/ast";
/**
 * Runtime guards for validating rich Markdown AST nodes.
 *
 * @example
 * ```ts
 * import { isBlockNode } from "markengine";
 * if (isBlockNode(value)) console.log(value.type);
 * ```
 */
export { isBlockNode, isInlineNode } from "./markdown/ast";
/**
 * Canonical (bracket-form) serializer for inline AST nodes — the editor's
 * stored source format; `serialize(parse(x))` is a fixed point.
 *
 * @example
 * ```ts
 * import { parseInline, serializeInlineNodes } from "markengine";
 * const canonical = serializeInlineNodes(parseInline("**bold**"));
 * ```
 */
export {
  getInlineNodesTextLength,
  serializeInlineNodes,
  splitNodesAtOffset,
} from "./inlineAst";
/**
 * Inline markdown → HTML string, in one call.
 *
 * @example
 * ```ts
 * import { parseInlineMarkdown } from "markengine";
 * const html = parseInlineMarkdown("**bold** and *italic*");
 * ```
 */
export { parseInlineMarkdown } from "./markdown/inlineMarkdown";
/**
 * Rich Markdown parser entry points.
 *
 * @example
 * ```ts
 * import { parse, parseInline } from "markengine";
 * const blocks = parse("# Title");
 * const inline = parseInline("**bold**");
 * const readme = parse("<p align=\"center\">hi</p>", { htmlSubset: true });
 * ```
 */
export { parse, parseInline, type RichParseOptions } from "./markdown/parser";
/**
 * The entry point that cannot throw: takes any value, normalises it (BOM,
 * line endings, NUL) and returns the blocks with a list of diagnostics.
 *
 * @example
 * ```ts
 * import { parseDocument } from "markengine";
 * const { blocks, diagnostics } = parseDocument(untrustedInput);
 * for (const d of diagnostics) console.warn(d.code, d.message);
 * ```
 */
export { parseDocument, type ParsedDocument } from "./markdown/document";
/**
 * One problem the engine found. `code` is stable; `message` is for people.
 *
 * @example
 * ```ts
 * import type { Diagnostic } from "markengine";
 * const errors = (list: Diagnostic[]) => list.filter((d) => d.severity === "error");
 * ```
 */
export type { Diagnostic, DiagnosticSeverity } from "./markdown/diagnostics";
/**
 * The problems visible in a parsed tree (duplicate heading ids, undefined or
 * unused footnotes, uneven table rows, dropped container attributes, empty
 * links, unsafe URLs), sorted by line. Lines come from `positions: true`.
 *
 * @example
 * ```ts
 * import { lintBlocks, parse } from "markengine";
 * const warnings = lintBlocks(parse("# A\n\n# A\n", { positions: true }));
 * // [{ code: "duplicate-heading-id", line: 3, … }]
 * ```
 */
export { lintBlocks } from "./markdown/lint";
/**
 * Image source policy for the README HTML subset: an absolute https: URL or
 * a path under one of the given media prefixes, else "" (render no image).
 *
 * @example
 * ```ts
 * import { sanitizeImageSrc } from "markengine";
 * sanitizeImageSrc("https://a.io/x.png", ["/api/media/uploads/"]); // "https://a.io/x.png"
 * sanitizeImageSrc("data:image/png;base64,AA", []); // ""
 * ```
 */
export { sanitizeImageSrc } from "./markdown/htmlSubset/imageSrc";
/**
 * Rich AST HTML renderer.
 *
 * @example
 * ```ts
 * import { parse, renderHtml } from "markengine";
 * const html = renderHtml(parse("# Title"));
 * ```
 */
export { renderHtml } from "./markdown/renderers/html";
/**
 * Options accepted by the rich AST HTML renderer.
 *
 * @example
 * ```ts
 * import type { HtmlRenderOptions } from "markengine";
 * const options: HtmlRenderOptions = { mode: "reading" };
 * ```
 */
export type { HtmlRenderOptions } from "./markdown/renderers/html";
/**
 * Render mode classes and resolvers shared by source, preview, and reading views.
 *
 * @example
 * ```ts
 * import { ReadingMode, resolveMarkdownMode } from "markengine";
 * const state = resolveMarkdownMode("reading") ?? new ReadingMode();
 * ```
 */
export {
  LivePreviewMode,
  ReadingMode,
  SourceMode,
  resolveIndexedMarkdownMode,
  resolveMarkdownMode,
} from "./markdown/renderers/renderMode";
/**
 * Render mode types shared by rich renderers.
 *
 * @example
 * ```ts
 * import type { MarkdownViewMode } from "markengine";
 * const mode: MarkdownViewMode = "live-preview";
 * ```
 */
export type {
  MarkdownModeResolver,
  MarkdownModeState,
  MarkdownViewMode,
} from "./markdown/renderers/renderMode";
/**
 * Legacy src/ parser, renderer, source-view, and incremental APIs.
 *
 * @example
 * ```ts
 * import { compileMarkdownToHtml, incrementalParse, parseMarkdown } from "markengine";
 * const previous = parseMarkdown("# Title");
 * const next = incrementalParse("# Title", previous, { fromLine: 0, toLine: 0, text: "# Next" });
 * const compiled = compileMarkdownToHtml("# Next");
 * ```
 */
export {
  compileMarkdownToHtml,
  compileMarkdownToSourceView,
  incrementalParse,
  parseInlines,
  parseMarkdown,
  renderSource,
  resolveIndexedModeState,
  resolveModeState,
  type IncrementalParseResult,
  type IncrementalPatch,
  type ParseOptions,
  type ParseResult,
  type RenderHtmlOptions,
  type SourceRenderOptions,
} from "./markdown";
/**
 * Options accepted by the rich inline HTML renderer.
 *
 * @example
 * ```ts
 * import type { InlineHtmlOptions } from "markengine";
 * const options: InlineHtmlOptions = { editorChrome: false };
 * ```
 */
export type { InlineHtmlOptions, ResolvedVariable } from "./markdown/renderers/inlineHtml";
/**
 * Browser worker client and worker configuration for MarkEngine offload.
 *
 * @example
 * ```ts
 * import { createBrowserMarkEngineWorkerClient } from "markengine";
 * const worker = createBrowserMarkEngineWorkerClient(new URL("./worker.js", import.meta.url));
 * ```
 */
export {
  DEFAULT_MARKENGINE_WORKER_SYNC_THRESHOLD_BYTES,
  MarkEngineWorker,
  createBrowserMarkEngineWorkerClient,
  type MarkEngineWorkerEndpoint,
  type MarkEngineWorkerOptions,
  type MarkEngineWorkerRenderOptions,
} from "./src/worker-client";
/**
 * Node worker client for server-side MarkEngine offload.
 *
 * @example
 * ```ts
 * import { createNodeMarkEngineWorkerClient } from "markengine";
 * const worker = createNodeMarkEngineWorkerClient();
 * ```
 */
export {
  createNodeMarkEngineWorkerClient,
  type NodeMarkEngineWorkerOptions,
} from "./src/node-worker-client";
/**
 * URL sugar: detect a single bare URL and turn it into `[hostname](url)` source.
 *
 * @example
 * ```ts
 * import { bareUrlToLinkSource, isSingleBareUrl } from "markengine";
 * const source = isSingleBareUrl(pasted) ? bareUrlToLinkSource(pasted) : pasted;
 * ```
 */
export { bareUrlToLinkSource, hostnameFromUrl, isSingleBareUrl } from "./markdown/urlSugar";
/**
 * Editor live-render gate predicate: true when a source contains a bare-URL shape, so a
 * scheme-less `www.…` autolinks while typing (the char-class gate omits `.`/`/`).
 *
 * @example
 * ```ts
 * import { containsBareUrlShape } from "markengine";
 * const shouldRerender = containsBareUrlShape("visit www.example.com now");
 * ```
 */
export { containsBareUrlShape } from "./markdown/parserInlineMatchers";

/**
 * Diagnostics as text for a terminal or a CI log: one entry per diagnostic,
 * with the source line quoted and the hint under it.
 *
 * @example
 * import { formatDiagnostics, parseDocument } from "markengine";
 * const { diagnostics } = parseDocument(source);
 * if (diagnostics.length > 0) console.error(formatDiagnostics(diagnostics, source, { file: "README.md" }));
 */
export { formatDiagnostics, type FormatDiagnosticsOptions } from "./markdown/formatDiagnostics";

/**
 * Render a document and get back what happened: the HTML, the diagnostics
 * (a failing override or transform is reported, never thrown) and the headings.
 *
 * @example
 * import { parseDocument, renderDocument } from "markengine";
 * const { blocks } = parseDocument(source);
 * const { html, diagnostics, headings } = renderDocument(blocks, {
 *   render: { heading: (node, ctx) => `<h${node.level} class="title">${ctx.children()}</h${node.level}>` },
 *   containers: { note: (node, ctx) => `<aside class="note">${ctx.children()}</aside>` },
 *   codeBlocks: { mermaid: (node, ctx) => `<pre class="mermaid">${ctx.escape(node.value)}</pre>` },
 * });
 */
export { renderDocument, type RenderedDocument } from "./markdown/renderers/renderDocument";

/**
 * What an override receives and returns. A returned string is inserted as is;
 * `undefined` keeps the default rendering.
 *
 * @example
 * import type { RenderOverrides } from "markengine";
 * const render: RenderOverrides = { link: (node, ctx) => `<a href="${ctx.escape(node.href)}">${ctx.children()}</a>` };
 */
export type { RenderContext, RenderOverride, RenderOverrides } from "./markdown/renderers/renderContext";

/**
 * Every heading of a document in order, nested ones included: the input of a
 * table of contents.
 *
 * @example
 * import { collectHeadings, parse } from "markengine";
 * collectHeadings(parse("# Guide\n\n## Install"));
 * // [{ level: 1, id: "guide", text: "Guide", line: undefined }, { level: 2, id: "install", ... }]
 */
export { collectHeadings, type HeadingEntry } from "./markdown/headings";

/**
 * Rewrite a tree: children first, then the node. Return the node, a
 * replacement, or null to remove it. The input is never mutated.
 *
 * @example
 * import { mapBlocks, parse } from "markengine";
 * mapBlocks(parse("# A\n\ntext"), (node) => (node.type === "heading" ? { ...node, level: 2 } : node));
 */
export { mapBlocks, type BlockMapper } from "./markdown/mapBlocks";

/**
 * Render options with every documentation feature on: heading anchors and
 * attributes, unique ids, `[[toc]]`, footnote section, code frames, block
 * attributes and tabs. Style fences and raw HTML stay off. `overrides` win.
 *
 * @example
 * import { docsPreset, parse, renderHtml } from "markengine";
 * renderHtml(parse("[[toc]]\n\n## Install"), docsPreset({ highlight: myHighlighter }));
 */
export { docsPreset } from "./markdown/docsPreset";

/**
 * A transform that reads `{.class #id --property=value}` after a heading's text
 * onto the heading. Put it before `uniqueHeadingIds()`.
 *
 * @example
 * import { headingAttributes, parse, renderHtml } from "markengine";
 * renderHtml(parse("## Waterloo {.defeat}"), { transform: [headingAttributes()] });
 */
export { headingAttributes } from "./markdown/headings";

/**
 * A transform that leaves no two headings with the same id (`intro`, `intro-1`, …).
 *
 * @example
 * import { parse, renderHtml, uniqueHeadingIds } from "markengine";
 * renderHtml(parse("# Intro\n\n# Intro"), { transform: [uniqueHeadingIds()] });
 */
export { uniqueHeadingIds } from "./markdown/headings";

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
export { tableOfContents, type TableOfContentsOptions } from "./markdown/tableOfContents";

/**
 * Read a code fence's info string: title, highlighted line ranges, line
 * numbers and diff. Never throws.
 *
 * @example
 * import { parseCodeInfo } from "markengine";
 * parseCodeInfo('title="a.ts" {1,3-5} showLineNumbers');
 * // { title: "a.ts", lines: [[1, 1], [3, 5]], showLineNumbers: true, startLine: 1, diff: false }
 */
export { parseCodeInfo, type CodeInfo } from "./markdown/codeInfo";
