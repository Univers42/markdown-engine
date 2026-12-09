// collectHeadings — every heading of a document in order, for a table of
// contents. Headings nested in quotes, lists, containers, callouts, toggles
// and HTML elements are included.

import { isBlockNode, type BlockNode } from "./ast";
import { mapBlocks } from "./mapBlocks";
import { inlineNodesToPlainText } from "./renderers/inlineHtml";
import { splitBlockAttributes } from "./renderers/blockAttributes";
import { slugify } from "./parserInlineUtils";

export interface HeadingEntry {
  level: 1 | 2 | 3 | 4 | 5 | 6;
  id: string | undefined;
  /** The heading's text without formatting. */
  text: string;
  /** 1-based source line, when the tree was parsed with positions. */
  line: number | undefined;
}

export function collectHeadings(blocks: BlockNode[]): HeadingEntry[] {
  const out: HeadingEntry[] = [];
  if (Array.isArray(blocks)) walk(blocks, out);
  return out;
}

function walk(blocks: BlockNode[], out: HeadingEntry[]): void {
  for (const node of blocks) {
    switch (node.type) {
      case "heading":
        out.push({ level: node.level, id: node.id, text: inlineNodesToPlainText(node.children), line: node.line });
        break;
      case "ordered_list":
      case "unordered_list":
      case "task_list":
        for (const item of node.children) walk(item.children, out);
        break;
      case "document":
      case "blockquote":
      case "list_item":
      case "callout":
      case "toggle":
      case "footnote_def":
      case "container":
        walk(node.children, out);
        break;
      case "html_element":
        walk(node.children.filter(isBlockNode), out);
        break;
      default:
        break;
    }
  }
}

/**
 * A transform that leaves no two headings with the same id: the second
 * `intro` becomes `intro-1`, the third `intro-2`, and a heading without an id
 * becomes `section`. A counter per id keeps a document of identical headings
 * linear.
 */
export function uniqueHeadingIds(): (blocks: BlockNode[]) => BlockNode[] {
  return (blocks) => {
    const used = new Set<string>();
    const next = new Map<string, number>();
    return mapBlocks(blocks, (node) => {
      if (node.type !== "heading") return node;
      const base = node.id || "section";
      let id = base;
      if (used.has(id)) {
        let suffix = next.get(base) ?? 1;
        do id = `${base}-${suffix++}`; while (used.has(id));
        next.set(base, suffix);
      }
      used.add(id);
      return id === node.id ? node : { ...node, id };
    });
  };
}

/**
 * A transform that reads `{.class #id --property=value}` after a heading's
 * text onto the heading. A group holding any other token stays text. Put it
 * before uniqueHeadingIds() and tableOfContents(), which then see clean text.
 */
export function headingAttributes(): (blocks: BlockNode[]) => BlockNode[] {
  return (blocks) => mapBlocks(blocks, (node) => {
    if (node.type !== "heading") return node;
    const last = node.children[node.children.length - 1];
    if (last?.type !== "text") return node;
    const found = splitBlockAttributes(last.value);
    const text = found.params ?? "";
    if (text.endsWith("}") || (!found.classes && !found.id && !found.style)) return node;
    const children = text ? [...node.children.slice(0, -1), { ...last, value: text }] : node.children.slice(0, -1);
    const heading = { ...node, children, id: found.id ?? slugify(inlineNodesToPlainText(children).trim()) };
    if (found.classes) heading.classes = found.classes;
    if (found.style) heading.style = found.style;
    return heading;
  });
}
