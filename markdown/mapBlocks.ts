// mapBlocks — the one tree-rewriting primitive. Children first, then the node:
// the callback returns the node, a replacement, or null to remove it. Subtrees
// nothing changed in are shared with the input, which is never mutated.
//
// List items and task items are not passed to the callback; their blocks are.

import { isBlockNode, type BlockNode } from "./ast";

export type BlockMapper = (node: BlockNode) => BlockNode | null;

export function mapBlocks(blocks: BlockNode[], fn: BlockMapper): BlockNode[] {
  return Array.isArray(blocks) ? mapList(blocks, fn) : [];
}

function mapList(blocks: BlockNode[], fn: BlockMapper): BlockNode[] {
  if (!Array.isArray(blocks)) return blocks;
  let out: BlockNode[] | null = null;
  for (let index = 0; index < blocks.length; index++) {
    const node = blocks[index];
    const mapped = isBlockNode(node) ? mapNode(node, fn) : null;
    if (out === null && mapped !== node) out = blocks.slice(0, index);
    if (out !== null && mapped !== null) out.push(mapped);
  }
  return out ?? blocks;
}

function mapNode(node: BlockNode, fn: BlockMapper): BlockNode | null {
  const result: unknown = fn(withMappedChildren(node, fn));
  return isBlockNode(result) ? result : null;
}

function mapItems<Item extends { children: BlockNode[] }>(items: Item[], fn: BlockMapper): Item[] {
  if (!Array.isArray(items)) return items;
  let out: Item[] | null = null;
  for (let index = 0; index < items.length; index++) {
    const item = items[index];
    const children = mapList(item.children, fn);
    if (out === null && children !== item.children) out = items.slice(0, index);
    if (out !== null) out.push(children === item.children ? item : { ...item, children });
  }
  return out ?? items;
}

function withMappedChildren(node: BlockNode, fn: BlockMapper): BlockNode {
  switch (node.type) {
    case "document":
    case "blockquote":
    case "list_item":
    case "callout":
    case "toggle":
    case "footnote_def":
    case "container": {
      const children = mapList(node.children, fn);
      return children === node.children ? node : { ...node, children };
    }
    case "ordered_list":
    case "unordered_list": {
      const children = mapItems(node.children, fn);
      return children === node.children ? node : { ...node, children };
    }
    case "task_list": {
      const children = mapItems(node.children, fn);
      return children === node.children ? node : { ...node, children };
    }
    case "html_element": {
      if (!Array.isArray(node.children)) return node;
      let changed = false;
      const children: typeof node.children = [];
      for (const child of node.children) {
        const mapped = isBlockNode(child) ? mapNode(child, fn) : child;
        if (mapped !== child) changed = true;
        if (mapped !== null) children.push(mapped);
      }
      return changed ? { ...node, children } : node;
    }
    default:
      return node;
  }
}
