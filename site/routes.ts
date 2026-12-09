// From a page's path in the docs folder to its URL: `guide/intro.md` is
// `/guide/intro/`, an `index` or `README` page is its folder's URL, and a
// `slug` in the front matter wins (absolute from `/`, else from the folder).

import { posix } from "node:path";

const PAGE_FILE = /\.(md|omd|markdown)$/i;

/** True for a file the site builds into a page. */
export function isPageFile(path: string): boolean {
  return PAGE_FILE.test(path);
}

/** The route of the page at `relPath` (always `/`-separated), ending in `/`. */
export function routeOf(relPath: string, slug?: unknown): string {
  const folder = posix.dirname(relPath) === "." ? "" : posix.dirname(relPath);
  let route: string;
  if (typeof slug === "string" && slug.trim() !== "") {
    route = posix.resolve("/", folder, slug.trim());
  } else {
    const name = posix.basename(relPath).replace(PAGE_FILE, "");
    route = posix.join("/", folder, /^(index|readme)$/i.test(name) ? "" : name);
  }
  return route.endsWith("/") ? route : `${route}/`;
}

/** The output file of a route, relative to the output folder. */
export function outputFileOf(route: string): string {
  return posix.join(route.slice(1), "index.html");
}
