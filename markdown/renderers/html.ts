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
import { parseHtmlFragment } from "../htmlSubset/nest";
import { renderInlineNodesToHtml, type InlineHtmlOptions } from "./inlineHtml";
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

export interface HtmlRenderOptions extends RenderOverrideOptions {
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
    "wrapperClass" | "externalLinks" | "classPrefix" | "sanitizeHtml" | "mode"
  >
> &
  Pick<HtmlRenderOptions, "blockModes" | "resolveBlockMode"> & {
    /** Present only when the caller gave overrides. */
    hooks?: RenderHooks;
    inlineOverride?: InlineHtmlOptions["override"];
  };

const defaults: ResolvedHtmlRenderOptions = {
  wrapperClass: "",
  externalLinks: true,
  classPrefix: "md",
  sanitizeHtml: false,
  mode: "reading",
};

export function renderHtml(
  blocks: BlockNode[],
  opts?: HtmlRenderOptions,
): string {
  if (hasRenderOverrides(opts) || opts?.transform != null) return renderHtmlGuarded(blocks, opts, null).html;
  const o: ResolvedHtmlRenderOptions = { ...defaults, ...opts };
  return wrapArticle(renderTopLevelBlocks(blocks, o), o);
}

function wrapArticle(inner: string, o: ResolvedHtmlRenderOptions): string {
  if (!o.wrapperClass) return inner;
  return `<article class="${esc(o.wrapperClass)}" data-mode="${resolveMarkdownMode(o.mode).name}">\n${inner}\n</article>`;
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
  const o: ResolvedHtmlRenderOptions = { ...defaults, ...opts };
  if (opts && hasRenderOverrides(opts)) installHooks(o, createRenderHooks(opts, diagnostics));
  const blocks = applyTransforms(asBlocks(input, diagnostics), opts?.transform, diagnostics);
  let html = "";
  for (let index = 0; index < blocks.length; index++) {
    if (index > 0) html += "\n";
    html += renderGuardedBlock(blocks, index, o, diagnostics);
  }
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
  const blockStateAttr = ` data-block-state="${modeState.getBlockState()}"`;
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

function renderBlockByDefault(
  node: BlockNode,
  o: ResolvedHtmlRenderOptions,
  modeState: MarkdownModeState,
): string {
  const blockStateAttr = ` data-block-state="${modeState.getBlockState()}"`;
  switch (node.type) {
    case "document":
      return renderChildBlocks(node.children, o, modeState);

    case "paragraph":
      return `<p${blockStateAttr}>${renderInlines(node.children, o)}</p>`;

    case "heading": {
      const tag = `h${node.level}`;
      const id = node.id ? ` id="${esc(node.id)}"` : "";
      return `<${tag}${id}${blockStateAttr}>${renderInlines(node.children, o)}</${tag}>`;
    }

    case "blockquote":
      return `<blockquote${blockStateAttr}>\n${renderChildBlocks(node.children, o, modeState)}\n</blockquote>`;

    case "code_block": {
      const langClass = node.lang ? ` class="language-${esc(node.lang)}"` : "";
      const metaAttr = node.meta ? ` data-meta="${esc(node.meta)}"` : "";
      return `<pre${metaAttr}${blockStateAttr}><code${langClass}>${esc(node.value)}</code></pre>`;
    }

    case "unordered_list":
      return `<ul${blockStateAttr}>\n${renderListItems(node.children, o, modeState, blockStateAttr)}\n</ul>`;

    case "ordered_list": {
      const start = node.start === 1 ? "" : ` start="${node.start}"`;
      return `<ol${start}${blockStateAttr}>\n${renderListItems(node.children, o, modeState, blockStateAttr)}\n</ol>`;
    }

    case "task_list":
      return `<ul class="${o.classPrefix}-task-list"${blockStateAttr}>\n${renderTaskListItems(node.children, o, modeState, blockStateAttr)}\n</ul>`;

    case "thematic_break":
      return `<hr${blockStateAttr} />`;

    case "table":
      return renderTable(node, o, modeState);

    case "callout": {
      const cls = esc(kindClassName(o.classPrefix, "callout", node.kind));
      const title = node.title.length
        ? `<div class="${o.classPrefix}-callout-title">${renderInlines(node.title, o)}</div>\n`
        : "";
      const body = renderChildBlocks(node.children, o, modeState);
      return `<div class="${cls}"${blockStateAttr}>\n${title}${body}\n</div>`;
    }

    case "math_block":
      return `<div class="${o.classPrefix}-math-block"${blockStateAttr}>${esc(node.value)}</div>`;

    case "html_block":
      return o.sanitizeHtml ? `<!-- sanitized html block -->` : renderChildBlocks(parseHtmlFragment(node.value), o, modeState);

    case "html_element":
      return renderHtmlElementToHtml(node, (child) =>
        isBlockNode(child) ? renderBlock(child, o, modeState) : renderInlines([child], o), o.externalLinks);

    case "footnote_def": {
      const body = renderChildBlocks(node.children, o, modeState);
      return `<div id="fn-${esc(node.label)}" class="${o.classPrefix}-footnote"${blockStateAttr}>\n<sup>${esc(node.label)}</sup>\n${body}\n</div>`;
    }

    case "definition_list":
      return `<dl${blockStateAttr}>\n${renderDefinitionItems(node.items, o)}\n</dl>`;

    case "toggle": {
      const summary = renderInlines(node.summary, o);
      return `<details${blockStateAttr}>\n<summary>${summary}</summary>\n${renderChildBlocks(node.children, o, modeState)}\n</details>`;
    }

    case "container": {
      const cls = esc(kindClassName(o.classPrefix, "container", node.kind));
      const params = node.params ? ` data-params="${esc(node.params)}"` : "";
      const body = renderChildBlocks(node.children, o, modeState);
      return `<div class="${cls}"${params}${blockStateAttr}>\n${body}\n</div>`;
    }

    default:
      return "";
  }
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
    const renderItem = (): string => `<li${blockStateAttr}>${renderChildBlocks(item.children, o, modeState)}</li>`;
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
      return `<li class="${o.classPrefix}-task-item"${blockStateAttr}><input type="checkbox"${checked} />${inner}</li>`;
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
  const blockStateAttr = ` data-block-state="${modeState.getBlockState()}"`;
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

  return `<table${blockStateAttr}>\n<thead><tr>${headCells}</tr></thead>\n<tbody>\n${bodyRows}\n</tbody>\n</table>`;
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
  });
}

function esc(str: string): string {
  return escapeHtml(str);
}
