/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   html.ts                                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/18 21:19:17 by dlesieur          #+#    #+#             */
/*   Updated: 2026/05/18 21:19:17 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

// HTML Renderer — AST → HTML string
//
//

import { isBlockNode, type BlockNode, type InlineNode, type ListItemNode, type TaskItemNode } from "../ast";
import type { Diagnostic } from "../diagnostics";
import {
  applyOverride,
  createRenderHooks,
  hasRenderOverrides,
  type RenderHooks,
  type RenderOverrideOptions,
  type RenderParts,
  type RenderableNode,
} from "./renderContext";
import {
  NO_STYLE,
  classAttr,
  createNodeStyling,
  styleOf,
  type NodeStyle,
  type NodeStyling,
  type NodeStylingOptions,
} from "./nodeStyling";
import { parseHtmlFragment } from "../htmlSubset/nest";
import { inlineNodesToPlainText, renderInlineNodesToHtml, type InlineHtmlOptions } from "./inlineHtml";
import { gatherFootnotes } from "./footnoteSection";
import { renderCodeFrame } from "./codeFrame";
import { splitBlockAttributes } from "./blockAttributes";
import { renderTabGroup, tabLabels } from "./tabs";
import { renderHtmlElementToHtml } from "./htmlSubset";
import {
  resolveIndexedMarkdownMode,
  resolveMarkdownMode,
  type MarkdownModeResolver,
  type MarkdownModeState,
  type MarkdownViewMode,
} from "./renderMode";
import { escapeHtml } from "../../renderCore";
import { kindClassName } from "../blockKind";

export type BlockTransform = (blocks: BlockNode[]) => BlockNode[];

export interface HtmlRenderOptions extends RenderOverrideOptions, NodeStylingOptions {
  /** `false` leaves out the editor's `data-block-state` and `data-mode` attributes. Default true. */
  blockState?: boolean;
  /** `true` reads `.class`, `#id` and `--property=value` from a container opener's trailing `{…}`. Default false. */
  blockAttributes?: boolean;
  /** `true` turns a ```` ```css style ```` fence into a `<style>` element: for documents you trust. Default false. */
  styleBlocks?: boolean;
  /** `true` writes raw HTML blocks as they are, unparsed: for documents you trust. Default false. */
  trustedHtml?: boolean;
  /** `true` turns a `:::tabs` block of `:::tab Name` blocks or code blocks into tabs, drawn without a script. Default false. */
  tabs?: boolean;
  /** `true` renders a code block as a figure: title, one span per line, highlighted and numbered lines, diff marks. */
  codeFrames?: boolean;
  /** The host's highlighter: HTML for a block's code, used as is. Undefined or null leaves the code plain. */
  highlight?: (code: string, lang: string) => string | null | undefined;
  /** Renders TeX: HTML for `tex`, display or inline. Null, undefined or a throw leaves the source shown. */
  math?: (tex: string, display: boolean) => string | null | undefined;
  /** Renders a mermaid, graphviz, dot, plantuml or d2 fence: HTML, or null to keep the code. */
  diagram?: (kind: string, source: string) => string | null | undefined;
  /** Read by renderDocument: turns the front matter's text into data, such as parsed YAML. */
  frontMatter?: (text: string) => unknown;
  /** `true` adds a permalink after the text of every heading that has an id. Default false. */
  headingAnchors?: boolean;
  /** `"section"` gathers the footnote definitions into one numbered section at the end, with links both ways. */
  footnotes?: "section";
  /** Rewrites of the tree, applied in order before rendering. */
  transform?: BlockTransform[];
  wrapperClass?: string;
  externalLinks?: boolean;
  classPrefix?: string;
  sanitizeHtml?: boolean;
  mode?: MarkdownViewMode;
  blockModes?: MarkdownViewMode[];
  resolveBlockMode?: MarkdownModeResolver<BlockNode>;
}

type ResolvedHtmlRenderOptions = Required<
  Pick<
    HtmlRenderOptions,
    "wrapperClass" | "externalLinks" | "classPrefix" | "sanitizeHtml" | "mode" | "blockState"
  >
> &
  Pick<HtmlRenderOptions, "blockModes" | "resolveBlockMode" | "headingAnchors" | "codeFrames" | "blockAttributes" | "styleBlocks" | "trustedHtml" | "tabs"> & {
    /** Tab groups written so far, to name each group's radios apart. */
    tabGroups?: number;
    /** The caller's `highlight`, made safe: a failure is reported and gives undefined. */
    highlightCode?: (node: CodeBlockNode) => string | undefined;
    /** The caller's `math`, made safe. */
    mathHtml?: (tex: string, display: boolean, line?: number) => string | undefined;
    /** The caller's `diagram`, made safe, asked only for diagram fences. */
    diagramHtml?: (node: CodeBlockNode) => string | undefined;
    /** Present only with `footnotes: "section"`. */
    footnoteRef?: InlineHtmlOptions["footnoteRef"];
    /** Present only when the caller gave overrides. */
    hooks?: RenderHooks;
    inlineOverride?: InlineHtmlOptions["override"];
    /** Present only when the caller gave `classes` or `attributes`. */
    styling?: NodeStyling;
    inlineStyle?: InlineHtmlOptions["styleOf"];
  };

const defaults: ResolvedHtmlRenderOptions = {
  wrapperClass: "",
  externalLinks: true,
  classPrefix: "md",
  sanitizeHtml: false,
  mode: "reading",
  blockState: true,
};

function resolveOptions(opts: HtmlRenderOptions | undefined, diagnostics: Diagnostic[] | null): ResolvedHtmlRenderOptions {
  const o: ResolvedHtmlRenderOptions = { ...defaults, ...opts };
  if (o.blockState !== false) o.blockState = true;
  const highlight = opts?.highlight;
  if (typeof highlight === "function") {
    o.highlightCode = (node) => callSafely(() => highlight(node.value, node.lang), "highlighter", "code block", node.line, diagnostics);
  }
  const math = opts?.math;
  if (typeof math === "function") {
    o.mathHtml = (tex, display, line) => callSafely(() => math(tex, display), "math hook", "formula", line, diagnostics);
  }
  const diagram = opts?.diagram;
  if (typeof diagram === "function") {
    o.diagramHtml = (node) => DIAGRAM_KINDS.has(node.lang.toLowerCase())
      ? callSafely(() => diagram(node.lang.toLowerCase(), node.value), "diagram hook", "diagram", node.line, diagnostics)
      : undefined;
  }
  const styling = createNodeStyling(opts, diagnostics);
  if (styling) {
    o.styling = styling;
    o.inlineStyle = (node, reserved) => styleOf(styling, node, reserved);
  }
  return o;
}

type CodeBlockNode = Extract<BlockNode, { type: "code_block" }>;

const DIAGRAM_KINDS = new Set(["mermaid", "graphviz", "dot", "plantuml", "d2"]);

/** A caller's hook: its string, or undefined, reported, when it throws or returns another type. */
function callSafely(
  call: () => unknown,
  hook: string,
  subject: string,
  line: number | undefined,
  diagnostics: Diagnostic[] | null,
): string | undefined {
  let result: unknown;
  try {
    result = call();
  } catch (cause) {
    diagnostics?.push(renderError(`The ${hook} failed on this ${subject}, so it is shown plain: ${errorText(cause)}`, line));
    return undefined;
  }
  if (typeof result === "string") return result;
  if (result != null) diagnostics?.push(renderError(`The ${hook} returned ${typeof result}, not a string, so this ${subject} is shown plain.`, line));
  return undefined;
}

function isStyleFence(node: CodeBlockNode): boolean {
  return node.lang.toLowerCase() === "css" && /(?:^|\s)style(?:\s|$)/.test(node.meta ?? "");
}

function stateAttr(o: ResolvedHtmlRenderOptions, modeState: MarkdownModeState): string {
  return o.blockState ? ` data-block-state="${modeState.getBlockState()}"` : "";
}

const NO_RESERVED: readonly string[] = [];

function blockStyle(o: ResolvedHtmlRenderOptions, node: RenderableNode, reserved = NO_RESERVED): NodeStyle {
  return o.styling === undefined ? NO_STYLE : styleOf(o.styling, node, reserved);
}

/** The caller's class and attributes for an element with no class of its own. */
function styleAttrs(style: NodeStyle): string {
  return style === NO_STYLE ? "" : `${classAttr(style)}${style.attrs}`;
}

export function renderHtml(
  blocks: BlockNode[],
  opts?: HtmlRenderOptions,
): string {
  if (hasRenderOverrides(opts) || opts?.transform != null || opts?.footnotes === "section") return renderHtmlGuarded(blocks, opts, null).html;
  const o = resolveOptions(opts, null);
  return wrapArticle(renderTopLevelBlocks(blocks, o), o);
}

function wrapArticle(inner: string, o: ResolvedHtmlRenderOptions): string {
  if (!o.wrapperClass) return inner;
  const mode = o.blockState ? ` data-mode="${resolveMarkdownMode(o.mode).name}"` : "";
  return `<article class="${esc(o.wrapperClass)}"${mode}>\n${inner}\n</article>`;
}

/**
 * The rendering behind renderDocument, and behind renderHtml once the caller
 * gives overrides or transforms: nothing the caller's code does can throw out
 * of it. `diagnostics` null drops the reports.
 */
export function renderHtmlGuarded(
  input: unknown,
  opts: HtmlRenderOptions | undefined,
  diagnostics: Diagnostic[] | null,
): { html: string; blocks: BlockNode[] } {
  const o = resolveOptions(opts, diagnostics);
  if (opts && hasRenderOverrides(opts)) installHooks(o, createRenderHooks(opts, diagnostics));
  let blocks = applyTransforms(asBlocks(input, diagnostics), opts?.transform, diagnostics);
  const notes = opts?.footnotes === "section" ? gatherFootnotes(blocks, o.classPrefix) : null;
  if (notes) {
    blocks = notes.blocks;
    o.footnoteRef = notes.reference;
  }
  let html = "";
  for (let index = 0; index < blocks.length; index++) {
    if (index > 0) html += "\n";
    html += renderGuardedBlock(blocks, index, o, diagnostics);
  }
  const section = notes?.html((def) =>
    renderGuardedBlock([{ type: "document", children: def.children, line: def.line }], 0, o, diagnostics));
  if (section) html += html ? `\n${section}` : section;
  return { html: wrapArticle(html, o), blocks };
}

function renderError(message: string, line?: number): Diagnostic {
  const diagnostic: Diagnostic = { code: "render-error", severity: "error", message };
  if (line !== undefined) diagnostic.line = line;
  return diagnostic;
}

function errorText(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function asBlocks(input: unknown, diagnostics: Diagnostic[] | null): BlockNode[] {
  if (Array.isArray(input)) return input.filter(isBlockNode);
  diagnostics?.push(renderError("The document to render is not a list of blocks, so nothing was rendered."));
  return [];
}

function applyTransforms(
  blocks: BlockNode[],
  transforms: BlockTransform[] | undefined,
  diagnostics: Diagnostic[] | null,
): BlockNode[] {
  if (!Array.isArray(transforms)) return blocks;
  let current = blocks;
  for (let index = 0; index < transforms.length; index++) {
    try {
      const next: unknown = transforms[index](current);
      if (!Array.isArray(next)) throw new TypeError("it did not return a list of blocks");
      current = next.filter(isBlockNode);
    } catch (cause) {
      diagnostics?.push(renderError(`Transform ${index + 1} failed and was skipped: ${errorText(cause)}`));
    }
  }
  return current;
}

function installHooks(o: ResolvedHtmlRenderOptions, hooks: RenderHooks): void {
  const modeState = resolveMarkdownMode(o.mode);
  o.hooks = hooks;
  o.inlineOverride = (node, renderDefault, renderChildren) =>
    applyOverride(hooks, node, renderParts(o, modeState, renderDefault, renderChildren));
}

function renderParts(
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
  renderDefault: () => string,
  renderChildren: () => string,
): RenderParts {
  return {
    default: renderDefault,
    children: renderChildren,
    renderBlocks: (blocks) => renderChildBlocks(blocks, o, modeState),
    renderInlines: (nodes) => renderInlines(nodes, o),
    escape: esc,
    classPrefix: o.classPrefix,
  };
}

// One top-level block. A failure costs that block its overrides, never the
// document: it is rendered again by default, and as its plain text if even
// that fails.
function renderGuardedBlock(
  blocks: BlockNode[],
  index: number,
  o: ResolvedHtmlRenderOptions,
  diagnostics: Diagnostic[] | null,
): string {
  const node = blocks[index];
  let modeState = resolveMarkdownMode(o.mode);
  try {
    modeState = resolveIndexedMarkdownMode(o.mode, index, node, o.blockModes, o.resolveBlockMode);
    return renderBlock(node, o, modeState);
  } catch (cause) {
    diagnostics?.push(renderError(`Rendering this ${node.type} failed, so it is shown by default: ${errorText(cause)}`, node.line));
  }
  if (o.hooks) o.hooks.disabled = true;
  try {
    return renderBlock(node, o, modeState);
  } catch {
    return `<pre>${esc(sourceTextOf(node))}</pre>`;
  } finally {
    if (o.hooks) o.hooks.disabled = false;
  }
}

// Every `value` string of a subtree, in order: what is left to show of a
// block the default renderer itself could not render.
function sourceTextOf(node: unknown, depth = 0): string {
  if (typeof node !== "object" || node === null || depth > 64) return "";
  let text = "";
  for (const [key, value] of Object.entries(node)) {
    if (key === "value" && typeof value === "string") text += `${value}\n`;
    else if (typeof value === "object") text += sourceTextOf(value, depth + 1);
  }
  return text;
}

function renderTopLevelBlocks(
  blocks: BlockNode[],
  o: ResolvedHtmlRenderOptions,
): string {
  let html = "";
  for (let index = 0; index < blocks.length; index++) {
    const blockState = resolveIndexedMarkdownMode(
      o.mode,
      index,
      blocks[index],
      o.blockModes,
      o.resolveBlockMode,
    );
    if (index > 0) html += "\n";
    html += renderBlock(blocks[index], o, blockState);
  }
  return html;
}

function renderChildBlocks(
  blocks: BlockNode[],
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
): string {
  let html = "";
  for (let index = 0; index < blocks.length; index++) {
    if (index > 0) html += "\n";
    html += renderBlock(blocks[index], o, modeState);
  }
  return html;
}

function renderBlock(
  node: BlockNode,
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
): string {
  if (o.hooks !== undefined) {
    const custom = overrideOf(node, o, modeState, () => renderBlockByDefault(node, o, modeState));
    if (custom !== undefined) return custom;
  }
  return renderBlockByDefault(node, o, modeState);
}

function overrideOf(
  node: RenderableNode,
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
  renderDefault: () => string,
): string | undefined {
  if (o.hooks === undefined) return undefined;
  return applyOverride(o.hooks, node, renderParts(o, modeState, renderDefault, () => renderChildrenOf(node, o, modeState)));
}

/** What `ctx.children()` gives an override of a block or list item. */
function renderChildrenOf(node: RenderableNode, o: ResolvedHtmlRenderOptions, modeState: MarkdownModeState): string {
  const blockStateAttr = stateAttr(o, modeState);
  switch (node.type) {
    case "paragraph":
    case "heading":
      return renderInlines(node.children, o);
    case "unordered_list":
    case "ordered_list":
      return renderListItems(node.children, o, modeState, blockStateAttr);
    case "task_list":
      return renderTaskListItems(node.children, o, modeState, blockStateAttr);
    case "task_item":
      return renderTaskItemContent(node.children, o, modeState);
    case "document":
    case "blockquote":
    case "list_item":
    case "callout":
    case "toggle":
    case "footnote_def":
    case "container":
      return renderChildBlocks(node.children, o, modeState);
    case "html_element": {
      let html = "";
      for (const child of node.children) {
        html += isBlockNode(child) ? renderBlock(child, o, modeState) : renderInlines([child], o);
      }
      return html;
    }
    default:
      return "";
  }
}

const ID_RESERVED: readonly string[] = ["id"];

function renderBlockByDefault(
  node: BlockNode,
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
): string {
  const blockStateAttr = stateAttr(o, modeState);
  const style = blockStyle(o, node, node.type === "heading" || node.type === "footnote_def" ? ID_RESERVED : NO_RESERVED);
  const tagAttrs = `${styleAttrs(style)}${blockStateAttr}`;
  switch (node.type) {
    case "document":
      return renderChildBlocks(node.children, o, modeState);

    case "paragraph":
      return `<p${tagAttrs}>${renderInlines(node.children, o)}</p>`;

    case "heading": {
      const tag = `h${node.level}`;
      const id = node.id ? ` id="${esc(node.id)}"` : "";
      const own = node.classes || node.style
        ? `${classAttr({ cls: `${style.cls}${esc(node.classes ?? "")}`, attrs: "" })}${node.style ? ` style="${esc(node.style)}"` : ""}${style.attrs}${blockStateAttr}`
        : tagAttrs;
      const anchor = o.headingAnchors === true && node.id
        ? `<a class="${o.classPrefix}-heading-anchor" href="#${esc(node.id)}" aria-label="Permalink: ${esc(inlineNodesToPlainText(node.children))}">#</a>`
        : "";
      return `<${tag}${id}${own}>${renderInlines(node.children, o)}${anchor}</${tag}>`;
    }

    case "blockquote":
      return `<blockquote${tagAttrs}>\n${renderChildBlocks(node.children, o, modeState)}\n</blockquote>`;

    case "code_block": {
      if (o.styleBlocks === true && isStyleFence(node)) return `<style>\n${node.value.replace(/</g, "\\3c ")}\n</style>`;
      const drawn = o.diagramHtml?.(node);
      if (drawn !== undefined) {
        const kind = esc(kindClassName(o.classPrefix, "diagram", node.lang.toLowerCase()));
        return `<div class="${kind}${style.cls}"${style.attrs}${blockStateAttr}>${drawn}</div>`;
      }
      const highlighted = o.highlightCode?.(node);
      if (o.codeFrames === true) {
        return renderCodeFrame({
          lang: node.lang, meta: node.meta, value: node.value, highlighted,
          classPrefix: o.classPrefix, extraClass: style.cls, extraAttrs: `${style.attrs}${blockStateAttr}`,
        });
      }
      const langClass = node.lang ? ` class="language-${esc(node.lang)}"` : "";
      const metaAttr = node.meta ? ` data-meta="${esc(node.meta)}"` : "";
      return `<pre${metaAttr}${tagAttrs}><code${langClass}>${highlighted ?? esc(node.value)}</code></pre>`;
    }

    case "unordered_list":
      return `<ul${tagAttrs}>\n${renderListItems(node.children, o, modeState, blockStateAttr)}\n</ul>`;

    case "ordered_list": {
      const start = node.start === 1 ? "" : ` start="${node.start}"`;
      return `<ol${start}${tagAttrs}>\n${renderListItems(node.children, o, modeState, blockStateAttr)}\n</ol>`;
    }

    case "task_list":
      return `<ul class="${o.classPrefix}-task-list${style.cls}"${style.attrs}${blockStateAttr}>\n${renderTaskListItems(node.children, o, modeState, blockStateAttr)}\n</ul>`;

    case "thematic_break":
      return `<hr${tagAttrs} />`;

    case "table":
      return renderTable(node, o, modeState);

    case "callout": {
      const cls = esc(kindClassName(o.classPrefix, "callout", node.kind));
      const title = node.title.length
        ? `<div class="${o.classPrefix}-callout-title">${renderInlines(node.title, o)}</div>\n`
        : "";
      const body = renderChildBlocks(node.children, o, modeState);
      return `<div class="${cls}${style.cls}"${style.attrs}${blockStateAttr}>\n${title}${body}\n</div>`;
    }

    case "math_block":
      return `<div class="${o.classPrefix}-math-block${style.cls}"${style.attrs}${blockStateAttr}>${o.mathHtml?.(node.value, true, node.line) ?? esc(node.value)}</div>`;

    case "html_block":
      if (o.sanitizeHtml) return `<!-- sanitized html block -->`;
      return o.trustedHtml === true ? node.value : renderChildBlocks(parseHtmlFragment(node.value), o, modeState);

    case "html_element":
      return renderHtmlElementToHtml(node, (child) =>
        isBlockNode(child) ? renderBlock(child, o, modeState) : renderInlines([child], o), o.externalLinks);

    case "footnote_def": {
      const body = renderChildBlocks(node.children, o, modeState);
      return `<div id="fn-${esc(node.label)}" class="${o.classPrefix}-footnote${style.cls}"${style.attrs}${blockStateAttr}>\n<sup>${esc(node.label)}</sup>\n${body}\n</div>`;
    }

    case "definition_list":
      return `<dl${tagAttrs}>\n${renderDefinitionItems(node.items, o)}\n</dl>`;

    case "toggle": {
      const summary = renderInlines(node.summary, o);
      return `<details${tagAttrs}>\n<summary>${summary}</summary>\n${renderChildBlocks(node.children, o, modeState)}\n</details>`;
    }

    case "container": {
      const cls = esc(kindClassName(o.classPrefix, "container", node.kind));
      const extra = o.blockAttributes === true ? splitBlockAttributes(node.params) : undefined;
      const paramText = extra ? extra.params : node.params;
      const params = paramText ? ` data-params="${esc(paramText)}"` : "";
      const own = extra
        ? `${extra.id === undefined ? "" : ` id="${esc(extra.id)}"`}${extra.style ? ` style="${esc(extra.style)}"` : ""}`
        : "";
      const open = `<div class="${cls}${style.cls}${esc(extra?.classes ?? "")}`;
      const rest = `"${params}${own}${style.attrs}${blockStateAttr}>\n`;
      const labels = o.tabs === true && node.kind === "tabs" ? tabLabels(node.children, paramsText(o)) : null;
      if (labels) {
        o.tabGroups = (o.tabGroups ?? 0) + 1;
        const panels = node.children.map((child) =>
          child.type === "container" ? renderChildBlocks(child.children, o, modeState) : renderBlock(child, o, modeState));
        return renderTabGroup(`${open} ${o.classPrefix}-tabs${rest}`, o.tabGroups, labels.map(esc), panels);
      }
      return `${open}${rest}${renderChildBlocks(node.children, o, modeState)}\n</div>`;
    }

    default:
      return "";
  }
}

/** A tab's name: its params, less any `{…}` attributes when they are read. */
function paramsText(o: ResolvedHtmlRenderOptions): (params: string) => string {
  return (params) => (o.blockAttributes === true ? splitBlockAttributes(params).params ?? "" : params);
}

function renderTaskItemContent(
  nodes: BlockNode[],
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
): string {
  // Keep the most common case compact so task text stays on the same visual line.
  if (nodes.length === 1 && nodes[0].type === "paragraph") {
    return renderInlines(nodes[0].children, o);
  }
  return renderChildBlocks(nodes, o, modeState);
}

function renderListItems(
  nodes: ListItemNode[],
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
  blockStateAttr: string,
): string {
  let html = "";
  for (let index = 0; index < nodes.length; index++) {
    if (index > 0) html += "\n";
    const item = nodes[index];
    const renderItem = (): string => `<li${styleAttrs(blockStyle(o, item))}${blockStateAttr}>${renderChildBlocks(item.children, o, modeState)}</li>`;
    html += overrideOf(item, o, modeState, renderItem) ?? renderItem();
  }
  return html;
}

function renderTaskListItems(
  nodes: TaskItemNode[],
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
  blockStateAttr: string,
): string {
  let html = "";
  for (let index = 0; index < nodes.length; index++) {
    const item = nodes[index];
    const renderItem = (): string => {
      const checked = item.checked ? " checked disabled" : " disabled";
      const inner = renderTaskItemContent(item.children, o, modeState);
      const style = blockStyle(o, item);
      return `<li class="${o.classPrefix}-task-item${style.cls}"${style.attrs}${blockStateAttr}><input type="checkbox"${checked} />${inner}</li>`;
    };
    if (index > 0) html += "\n";
    html += overrideOf(item, o, modeState, renderItem) ?? renderItem();
  }
  return html;
}

function renderDefinitionItems(
  items: Extract<BlockNode, { type: "definition_list" }>["items"],
  o: ResolvedHtmlRenderOptions,
): string {
  let html = "";
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    if (index > 0) html += "\n";
    html += `<dt>${renderInlines(item.term, o)}</dt>\n`;
    for (let definitionIndex = 0; definitionIndex < item.definitions.length; definitionIndex++) {
      if (definitionIndex > 0) html += "\n";
      html += `<dd>${renderInlines(item.definitions[definitionIndex], o)}</dd>`;
    }
  }
  return html;
}

function renderTable(
  node: Extract<BlockNode, { type: "table" }>,
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
): string {
  const blockStateAttr = stateAttr(o, modeState);
  const alignStyle = (i: number): string => {
    const a = node.alignments[i];
    return a ? ` style="text-align:${a}"` : "";
  };

  let headCells = "";
  for (let index = 0; index < node.head.cells.length; index++) {
    const cell = node.head.cells[index];
    headCells += `<th${alignStyle(index)}>${renderInlines(cell.children, o)}</th>`;
  }

  let bodyRows = "";
  for (let rowIndex = 0; rowIndex < node.rows.length; rowIndex++) {
    const row = node.rows[rowIndex];
    if (rowIndex > 0) bodyRows += "\n";
    bodyRows += "<tr>";
    for (let cellIndex = 0; cellIndex < row.cells.length; cellIndex++) {
      const cell = row.cells[cellIndex];
      bodyRows += `<td${alignStyle(cellIndex)}>${renderInlines(cell.children, o)}</td>`;
    }
    bodyRows += "</tr>";
  }

  return `<table${styleAttrs(blockStyle(o, node))}${blockStateAttr}>\n<thead><tr>${headCells}</tr></thead>\n<tbody>\n${bodyRows}\n</tbody>\n</table>`;
}

function renderInlines(
  nodes: InlineNode[],
  o: ResolvedHtmlRenderOptions,
): string {
  return renderInlineNodesToHtml(nodes, {
    classPrefix: o.classPrefix,
    editorChrome: false,
    externalLinks: o.externalLinks,
    override: o.inlineOverride,
    styleOf: o.inlineStyle,
    footnoteRef: o.footnoteRef,
    math: o.mathHtml && ((tex) => o.mathHtml?.(tex, false)),
  });
}

function esc(str: string): string {
  return escapeHtml(str);
}
