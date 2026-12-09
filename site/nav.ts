// The sidebar, built from the docs folder's tree as Docusaurus builds it:
// each folder is a category (named and placed by its `_category_.json`, else
// by its name), its `index`/`README` page is the category's own link, and
// entries sort by position, then label.

import { posix } from "node:path";
import { numberPrefix, withoutNumberPrefix } from "./routes";
import type { Category, NavItem, Page } from "./types";

/** The sidebar of `pages`; `categories` maps a folder path to its `_category_.json`. */
export function buildSidebar(pages: Page[], categories: Map<string, Category>): NavItem[] {
  const root: NavItem = { label: "", position: 0, children: [] };
  const folders = new Map<string, NavItem>([["", root]]);
  const folderOf = (path: string): NavItem => {
    const known = folders.get(path);
    if (known) return known;
    const name = posix.basename(path);
    const category = categories.get(path) ?? {};
    const item: NavItem = {
      label: category.label ?? withoutNumberPrefix(name),
      position: category.position ?? numberPrefix(name),
      children: [],
      collapsed: category.collapsed,
    };
    folderOf(posix.dirname(path) === "." ? "" : posix.dirname(path)).children?.push(item);
    folders.set(path, item);
    return item;
  };
  for (const page of pages) {
    const dir = posix.dirname(page.file) === "." ? "" : posix.dirname(page.file);
    const isIndex = /^(index|readme)\.[^.]+$/i.test(posix.basename(page.file));
    if (isIndex && dir !== "") folderOf(dir).route = page.route;
    else {
      // The home page leads the sidebar unless it sets its own position.
      const home = page.route === "/" && typeof page.data.sidebar_position !== "number";
      folderOf(dir).children?.push({ label: page.label, route: page.route, position: home ? -Infinity : page.position });
    }
  }
  sortItems(root.children ?? []);
  return root.children ?? [];
}

function sortItems(items: NavItem[]): void {
  items.sort((a, b) => a.position - b.position || a.label.localeCompare(b.label, undefined, { numeric: true }));
  for (const item of items) if (item.children) sortItems(item.children);
}

/** The routes in reading order: a folder's own page, then its entries. */
export function readingOrder(items: NavItem[]): string[] {
  return items.flatMap((item) => [...(item.route ? [item.route] : []), ...readingOrder(item.children ?? [])]);
}

/** The folders that lead to `route`, outermost first; undefined when no entry has it. */
export function trailTo(items: NavItem[], route: string): NavItem[] | undefined {
  for (const item of items) {
    if (item.route === route) return [];
    const inner = item.children ? trailTo(item.children, route) : undefined;
    if (inner) return [item, ...inner];
  }
  return undefined;
}
