// tableOfContents — a transform that replaces a paragraph that is exactly
// `[[toc]]` or `[toc]` by a nested list of links to the document's headings,
// inside a container of kind `toc`. With no heading in range the marker is
// removed. Run it after uniqueHeadingIds so the links are unambiguous.
//
// The AST has no `nav`: the list sits in a `div`. Override it with
// `containers: { toc }` when the host wants a landmark.

import type { BlockNode, ListItemNode } from "./ast";
import { collectHeadings, type HeadingEntry } from "./headings";
import { mapBlocks } from "./mapBlocks";

export interface TableOfContentsOptions {
  /** Shallowest heading level listed, 1 to 6. Default 2. */
  minLevel?: number;
  /** Deepest heading level listed, 1 to 6. Default 3. */
  maxLevel?: number;
}

const MARKER = /^\s*(?:\[\[toc\]\]|\[toc\])\s*$/i;

export function tableOfContents(options?: TableOfContentsOptions): (blocks: BlockNode[]) => BlockNode[] {
  const min = levelOf(options?.minLevel, 2);
  const max = levelOf(options?.maxLevel, 3);
  return (blocks) => {
    let toc: BlockNode | null | undefined;
    return mapBlocks(blocks, (node) => {
      if (!isMarker(node)) return node;
      toc ??= build(collectHeadings(blocks), min, max);
      return toc;
    });
  };
}

function levelOf(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 6 ? value : fallback;
}

function isMarker(node: BlockNode): boolean {
  if (node.type !== "paragraph" || node.children.length !== 1) return false;
  const only = node.children[0];
  return only.type === "text" && MARKER.test(only.value);
}

interface Entry {
  heading: HeadingEntry;
  children: Entry[];
}

function build(headings: HeadingEntry[], min: number, max: number): BlockNode | null {
  const root: Entry[] = [];
  const open: { level: number; entries: Entry[] }[] = [{ level: 0, entries: root }];
  for (const heading of headings) {
    if (!heading.id || heading.level < min || heading.level > max) continue;
    while (open.length > 1 && open[open.length - 1].level >= heading.level) open.pop();
    const entry: Entry = { heading, children: [] };
    open[open.length - 1].entries.push(entry);
    open.push({ level: heading.level, entries: entry.children });
  }
  return root.length === 0 ? null : { type: "container", kind: "toc", children: [listOf(root)] };
}

// At most six levels deep: one per heading level.
function listOf(entries: Entry[]): BlockNode {
  return { type: "unordered_list", children: entries.map(itemOf) };
}

function itemOf(entry: Entry): ListItemNode {
  const link: BlockNode = {
    type: "paragraph",
    children: [{ type: "link", href: `#${entry.heading.id ?? ""}`, children: [{ type: "text", value: entry.heading.text }] }],
  };
  return { type: "list_item", children: entry.children.length > 0 ? [link, listOf(entry.children)] : [link] };
}
