// Every link and image in every page, checked once the whole site is
// rendered. A link to a `.md` file becomes the URL of that page; a relative
// link to another file of the docs folder (an image beside the page) is
// copied into the site and pointed at; a link to a page, file or `#anchor`
// that does not exist is an error with its file and line. The HTML read here
// is the renderer's own output, where every attribute is quoted and escaped,
// so a plain `href="…"` scan sees exactly its links.

import { existsSync, statSync } from "node:fs";
import { join, posix } from "node:path";
import { isPageFile } from "./routes";
import type { FileDiagnostic, Page, Site } from "./types";

const LINK = /\s(href|src)="([^"]*)"/g;
const ID = /\sid="([^"]*)"/g;

/**
 * Rewrites links to `.md` files and docs-folder files, and reports broken
 * links and anchors. Returns the docs-folder files the pages link to.
 */
export function checkLinks(site: Site, sources: Map<string, string>, diagnostics: FileDiagnostic[], generated: Page[] = []): Set<string> {
  const byFile = new Map(site.pages.map((page) => [page.file, page]));
  const byRoute = new Map([...site.pages, ...generated].map((page) => [page.route, page]));
  const ids = new Map(site.pages.map((page) => [page, new Set([...page.html.matchAll(ID)].map((found) => unescape(found[1])))]));
  const assets = new Set<string>();
  const isDocsFile = (file: string) => !isPageFile(file) && isRegularFile(join(site.config.docsDir, file));

  for (const page of site.pages) {
    const source = sources.get(page.file) ?? "";
    const folder = posix.dirname(page.file);
    page.html = page.html.replace(LINK, (whole, attribute: string, escaped: string) => {
      const href = unescape(escaped);
      if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(href) || href === "") return whole;
      const hash = href.indexOf("#");
      const path = decode(hash < 0 ? href : href.slice(0, hash));
      const anchor = hash < 0 ? "" : decode(href.slice(hash + 1));
      const fragment = hash < 0 ? "" : href.slice(hash);
      const report = (message: string) =>
        diagnostics.push({ file: page.file, line: lineOf(source, escaped, href), code: "broken-link", severity: "error", message });
      const point = (url: string) => ` ${attribute}="${escapeAttribute(url)}"`;
      const relative = posix.normalize(path.startsWith("/") ? path.slice(1) : posix.join(folder, path));

      let target: Page | undefined = page;
      let rewritten = whole;
      if (path !== "" && isPageFile(path)) {
        target = byFile.get(relative);
        if (!target) {
          report(`The link to ${path} points to no page of the site.`);
          return whole;
        }
        rewritten = point(site.href(target.route) + fragment);
      } else if (path !== "" && !path.startsWith("/") && isDocsFile(relative)) {
        assets.add(relative);
        return point(site.href(relative) + fragment);
      } else if (path !== "") {
        const resolved = new URL(path, `http://site${page.route}`).pathname;
        target = byRoute.get(resolved.endsWith("/") ? resolved : `${resolved}/`);
        if (!target) {
          if (!isSiteFile(site, decode(resolved))) report(`The ${attribute === "src" ? "image" : "link"} ${path} points to no page or file of the site.`);
          return whole;
        }
      }
      if (anchor !== "" && !ids.get(target)?.has(anchor)) {
        report(`The link to #${anchor} points to no heading or anchor of ${target === page ? "this page" : target.file}.`);
      }
      return rewritten;
    });
  }
  return assets;
}

function isSiteFile(site: Site, path: string): boolean {
  const relative = path.replace(/^\/+/, "");
  return relative.startsWith("assets/") || isRegularFile(join(site.config.staticDir, relative));
}

function isRegularFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

/** The line where the link's target is written; ponytail: the first occurrence wins. */
function lineOf(source: string, ...targets: string[]): number | undefined {
  for (const target of targets) {
    const at = source.indexOf(`(${target}`);
    const index = at >= 0 ? at : source.indexOf(target);
    if (index >= 0) return source.slice(0, index).split("\n").length;
  }
  return undefined;
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function unescape(value: string): string {
  return value.replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");
}

function escapeAttribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
}
