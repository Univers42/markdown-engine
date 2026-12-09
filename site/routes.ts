// From a page's path in the docs folder to its URL: `guide/intro.md` is
// `/guide/intro/`, an `index` or `README` page is its folder's URL, number
// prefixes (`01-intro`) are dropped, and a
// `slug` in the front matter wins (absolute from `/`, else from the folder).

import { posix } from "node:path";

const PAGE_FILE = /\.(md|omd|markdown)$/i;
const NUMBER_PREFIX = /^(\d+)\s*[-_.]+\s*/;

/** A file or folder name without its ordering prefix: `01-intro` → `intro`. */
export function withoutNumberPrefix(name: string): string {
  return name.replace(NUMBER_PREFIX, "") || name;
}

/** The ordering prefix of a name, or Infinity. */
export function numberPrefix(name: string): number {
  const found = NUMBER_PREFIX.exec(name);
  return found ? Number(found[1]) : Infinity;
}

/** True for a file the site builds into a page. */
export function isPageFile(path: string): boolean {
  return PAGE_FILE.test(path);
}

/** The route of the page at `relPath` (always `/`-separated), ending in `/`. */
export function routeOf(relPath: string, slug?: unknown): string {
  const folder = posix.dirname(relPath) === "." ? "" : posix.dirname(relPath);
  let route: string;
  if (typeof slug === "string" && slug.trim() !== "") {
    route = posix.resolve("/", ...folder.split("/").map(withoutNumberPrefix), slug.trim());
  } else {
    const name = posix.basename(relPath).replace(PAGE_FILE, "");
    const parts = folder === "" ? [] : folder.split("/");
    if (!/^(index|readme)$/i.test(name)) parts.push(name);
    route = posix.join("/", ...parts.map(withoutNumberPrefix));
  }
  return route.endsWith("/") ? route : `${route}/`;
}

/** The output file of a route, relative to the output folder. */
export function outputFileOf(route: string): string {
  return posix.join(route.slice(1), "index.html");
}
