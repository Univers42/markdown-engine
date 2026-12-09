// collectHeadings — every heading of a document in order, for a table of
// contents. Headings nested in quotes, lists, containers, callouts, toggles
// and HTML elements are included.

import { isBlockNode, type BlockNode } from "./ast";
import { inlineNodesToPlainText } from "./renderers/inlineHtml";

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
