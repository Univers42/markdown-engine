// Lint — the problems visible in a finished tree, found by one walk over it.
//
// Blocks carry `line` only from parse(source, { positions: true }); an inline
// problem reports the line of the block that holds it. Without positions the
// diagnostics come without a line.

import { sanitizeUrl } from "../renderCore";
import { isBlockNode, type BlockNode, type InlineNode } from "./ast";
import type { Diagnostic } from "./diagnostics";

interface LintState {
  readonly out: Diagnostic[];
  /** Heading id → line of its first use, and how many headings use it. */
  readonly headings: Map<string, { line: number | undefined; uses: number }>;
  /** Footnote label → line of its first definition. */
  readonly footnoteDefs: Map<string, number | undefined>;
  readonly footnoteRefs: { label: string; line: number | undefined }[];
}

export function lintBlocks(blocks: BlockNode[]): Diagnostic[] {
  const state: LintState = { out: [], headings: new Map(), footnoteDefs: new Map(), footnoteRefs: [] };
  walkBlocks(blocks, undefined, state);
  const referenced = new Set<string>();
  for (const { label, line } of state.footnoteRefs) {
    referenced.add(label);
    if (!state.footnoteDefs.has(label)) {
      report(state, "undefined-footnote", `Footnote "${label}" is referenced but never defined.`, line,
        `Add a definition: [^${label}]: …`);
    }
  }
  for (const [label, line] of state.footnoteDefs) {
    if (!referenced.has(label)) {
      report(state, "unused-footnote", `Footnote "${label}" is defined but never referenced.`, line,
        `Reference it with [^${label}], or remove the definition.`);
    }
  }
  return state.out.sort((a, b) => (a.line ?? 0) - (b.line ?? 0));
}

function report(state: LintState, code: string, message: string, line: number | undefined, hint?: string): void {
  const diagnostic: Diagnostic = { code, severity: "warning", message };
  if (line !== undefined) diagnostic.line = line;
  if (hint !== undefined) diagnostic.hint = hint;
  state.out.push(diagnostic);
}

function walkBlocks(blocks: BlockNode[], outerLine: number | undefined, state: LintState): void {
  for (const block of blocks) walkBlock(block, block.line ?? outerLine, state);
}

function walkBlock(node: BlockNode, line: number | undefined, state: LintState): void {
  switch (node.type) {
    case "paragraph":
      return walkInlines(node.children, line, state);
    case "heading":
      lintHeading(node.id, node.level, node.children, line, state);
      return walkInlines(node.children, line, state);
    case "table": {
      for (const cell of node.head.cells) walkInlines(cell.children, line, state);
      const width = node.head.cells.length;
      for (const row of node.rows) {
        const rowLine = row.line ?? line;
        if (row.cells.length !== width) {
          const cells = `${row.cells.length} cell${row.cells.length === 1 ? "" : "s"}`;
          report(state, "table-row-width", `This table row has ${cells}; the header has ${width}.`, rowLine);
        }
        for (const cell of row.cells) walkInlines(cell.children, rowLine, state);
      }
      return;
    }
    case "callout":
      walkInlines(node.title, line, state);
      return walkBlocks(node.children, line, state);
    case "toggle":
      walkInlines(node.summary, line, state);
      return walkBlocks(node.children, line, state);
    case "footnote_def":
      if (!state.footnoteDefs.has(node.label)) state.footnoteDefs.set(node.label, line);
      return walkBlocks(node.children, line, state);
    case "definition_list":
      for (const item of node.items) {
        walkInlines(item.term, line, state);
        for (const definition of item.definitions) walkInlines(definition, line, state);
      }
      return;
    case "container":
      if (node.attributes && node.attributes.dropped.length > 0) {
        report(state, "dropped-attribute",
          `Some container attributes were dropped (${node.attributes.dropped.join(", ")}).`, line,
          "Write attributes as {key=value}, each key once.");
      }
      return walkBlocks(node.children, line, state);
    case "ordered_list":
    case "unordered_list":
    case "task_list":
      for (const item of node.children) walkBlocks(item.children, item.line ?? line, state);
      return;
    case "document":
    case "blockquote":
    case "list_item":
      return walkBlocks(node.children, line, state);
    case "html_element":
      for (const child of node.children) {
        if (isBlockNode(child)) walkBlock(child, child.line ?? line, state);
        else walkInline(child, line, state);
      }
      return;
    default:
      return;
  }
}

function lintHeading(
  id: string | undefined,
  level: number,
  children: InlineNode[],
  line: number | undefined,
  state: LintState,
): void {
  if (!id) return;
  const first = state.headings.get(id);
  if (!first) {
    state.headings.set(id, { line, uses: 1 });
    return;
  }
  first.uses += 1;
  const where = first.line === undefined ? "" : ` on line ${first.line}`;
  report(state, "duplicate-heading-id", `This heading id "${id}" is already used${where}.`, line,
    `Give one of them an explicit id: ${"#".repeat(level)} ${plainText(children)} {#${id}-${first.uses}}`);
}

function walkInlines(nodes: InlineNode[], line: number | undefined, state: LintState): void {
  for (const node of nodes) walkInline(node, line, state);
}

function walkInline(node: InlineNode, line: number | undefined, state: LintState): void {
  switch (node.type) {
    case "link":
      if (node.href.trim() === "") report(state, "empty-link", "This link has no target.", line);
      else lintUrl(node.href, line, state);
      if (!hasVisibleContent(node.children)) {
        report(state, "empty-link", "This link has no visible text.", line, "Put the text to click between the brackets.");
      }
      return walkInlines(node.children, line, state);
    case "image":
      return lintUrl(node.src, line, state);
    case "footnote_ref":
      state.footnoteRefs.push({ label: node.label, line });
      return;
    default:
      if ("children" in node) walkInlines(node.children, line, state);
  }
}

function lintUrl(url: string, line: number | undefined, state: LintState): void {
  if (url.trim() === "" || sanitizeUrl(url) !== "") return;
  report(state, "unsafe-url", `The URL "${url}" is not allowed, so it is left out of the output.`, line,
    "Use an http(s), mailto: or tel: URL, or a relative path.");
}

function hasVisibleContent(nodes: InlineNode[]): boolean {
  return nodes.some((node) => {
    switch (node.type) {
      case "text":
      case "code":
      case "math_inline":
        return node.value.trim() !== "";
      case "line_break":
        return false;
      default:
        return "children" in node ? hasVisibleContent(node.children) : true;
    }
  });
}

function plainText(nodes: InlineNode[]): string {
  let text = "";
  for (const node of nodes) {
    if (node.type === "text" || node.type === "code" || node.type === "math_inline") text += node.value;
    else if ("children" in node) text += plainText(node.children);
  }
  return text;
}
