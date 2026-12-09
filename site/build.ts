// `markengine build`: every page of the docs folder rendered through the docs
// preset into `<outDir>/<route>/index.html`, the static folder copied, and
// every problem returned as a diagnostic with its file. Nothing here throws
// for a bad page: the page is reported and the rest of the site still builds.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join, posix, relative, sep } from "node:path";
import { escapeHtml } from "../renderCore";
import { docsPreset } from "../markdown/docsPreset";
import { parseDocument } from "../markdown/document";
import { renderDocument } from "../markdown/renderers/renderDocument";
import markengineCss from "../styles/markengine.css";
import darkCss from "../styles/themes/dark.css";
import highContrastCss from "../styles/themes/high-contrast.css";
import lightCss from "../styles/themes/light.css";
import clientJs from "./client.mjs";
import siteCss from "./site.css";
import { loadConfig } from "./config";
import { parseFrontMatter, type FrontMatter } from "./frontMatter";
import { defaultTemplates, notFoundPage, tagRoute } from "./layout";
import { buildSidebar, readingOrder } from "./nav";
import { numberPrefix } from "./routes";
import { searchIndex } from "./search";
import { checkLinks } from "./links";
import type { Category, FileDiagnostic, Page, Site, SiteConfig } from "./types";
import { isPageFile, outputFileOf, routeOf } from "./routes";

export interface BuildResult {
  config: SiteConfig;
  pages: Page[];
  diagnostics: FileDiagnostic[];
  /** Page sources by file, for printing diagnostics with their line. */
  sources: Map<string, string>;
  /** The site the templates saw; absent when nothing was built. */
  site?: Site;
}

export interface BuildOptions {
  /** `false` checks the site without writing it. Default true. */
  write?: boolean;
}

/** Builds the site in `root`. */
export async function build(root: string, overrides: Partial<SiteConfig> = {}, options: BuildOptions = {}): Promise<BuildResult> {
  const config = await loadConfig(root, overrides);
  const diagnostics: FileDiagnostic[] = [];
  const sources = new Map<string, string>();
  if (!existsSync(config.docsDir)) {
    diagnostics.push({ code: "render-error", severity: "error", message: `The docs folder ${config.docsDir} does not exist.` });
    return { config, pages: [], diagnostics, sources };
  }
  const pages: Page[] = [];
  const routes = new Map<string, string>();
  for (const file of pageFiles(config.docsDir)) {
    const source = readFileSync(join(config.docsDir, file), "utf8");
    sources.set(file, source);
    const page = renderPage(file, source, config, diagnostics);
    if (!page) continue;
    const taken = routes.get(page.route);
    if (taken) {
      diagnostics.push({ file, code: "render-error", severity: "error", message: `The page's URL ${page.route} is already the URL of ${taken}; this page is left out.` });
      continue;
    }
    routes.set(page.route, file);
    pages.push(page);
  }
  const site = siteOf(config, pages, readCategories(config.docsDir, pages, diagnostics));
  const tagPages = tagPagesOf(pages, site);
  const assets = checkLinks(site, sources, diagnostics, tagPages);
  const generated = new Map([
    ["markengine.css", [markengineCss, lightCss, darkCss, highContrastCss, siteCss].join("\n")],
    ["markengine.js", clientJs],
    ...(config.search ? [["search-index.json", JSON.stringify(searchIndex(pages, site.href))] as const] : []),
  ]);
  for (const [name, content] of generated) site.assets[name] = `assets/${hashedName(name, content)}`;
  if (options.write === false) return { config, pages, diagnostics, sources, site };
  rmSync(config.outDir, { recursive: true, force: true });
  if (existsSync(config.staticDir)) cpSync(config.staticDir, config.outDir, { recursive: true });
  for (const asset of assets) cpSync(join(config.docsDir, asset), join(config.outDir, asset));
  for (const [name, content] of generated) write(join(config.outDir, site.assets[name]), content);
  for (const page of [...pages, ...tagPages]) write(join(config.outDir, outputFileOf(page.route)), site.templates.page(page, site));
  writeUnlessGiven(config.outDir, "404.html", () => site.templates.page(notFoundPage(config.strings), site));
  if (config.url) {
    writeUnlessGiven(config.outDir, "sitemap.xml", () => sitemap(pages, site));
    writeUnlessGiven(config.outDir, "robots.txt", () => `User-agent: *\nAllow: /\nSitemap: ${config.url}${site.href("sitemap.xml")}\n`);
  }
  return { config, pages, diagnostics, sources, site };
}

function renderPage(file: string, source: string, config: SiteConfig, diagnostics: FileDiagnostic[]): Page | undefined {
  const parsed = parseDocument(source);
  const rendered = renderDocument(parsed.blocks, docsPreset({ styleBlocks: true, ...config.render, frontMatter: parseFrontMatter }));
  for (const diagnostic of [...parsed.diagnostics, ...rendered.diagnostics]) diagnostics.push({ ...diagnostic, file });
  const data = (rendered.frontMatter?.data ?? {}) as FrontMatter;
  if (data.draft === true) return undefined;
  const h1 = rendered.headings.find((heading) => heading.level === 1)?.text;
  const title = text(data.title) || h1 || posix.basename(file).replace(/\.[^.]+$/, "");
  const page: Page = {
    file,
    route: routeOf(file, data.slug),
    title,
    description: text(data.description),
    html: rendered.html,
    headings: rendered.headings,
    data,
    label: text(data.sidebar_label) || title,
    position: typeof data.sidebar_position === "number" ? data.sidebar_position : numberPrefix(posix.basename(file)),
  };
  if (config.lastUpdated) page.updated = lastCommitDate(join(config.docsDir, file));
  return page;
}

function siteOf(config: SiteConfig, pages: Page[], categories: Map<string, Category>): Site {
  const sidebar = buildSidebar(pages, categories);
  const byRoute = new Map(pages.map((page) => [page.route, page]));
  return {
    config,
    pages,
    sidebar,
    order: readingOrder(sidebar).flatMap((route) => byRoute.get(route) ?? []),
    templates: { ...defaultTemplates, ...config.templates },
    href: (path) => (/^[a-z][a-z\d+.-]*:/i.test(path) ? path : config.baseUrl + path.replace(/^\/+/, "")),
    assets: {},
  };
}

/** Each folder's `_category_.json`, by folder path; a file that is not valid JSON is reported. */
function readCategories(docsDir: string, pages: Page[], diagnostics: FileDiagnostic[]): Map<string, Category> {
  const categories = new Map<string, Category>();
  const folders = new Set(pages.flatMap((page) => {
    const parts = page.file.split("/").slice(0, -1);
    return parts.map((_, index) => parts.slice(0, index + 1).join("/"));
  }));
  for (const folder of folders) {
    const file = join(docsDir, folder, "_category_.json");
    if (!existsSync(file)) continue;
    try {
      const raw: unknown = JSON.parse(readFileSync(file, "utf8"));
      const value = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
      categories.set(folder, {
        label: typeof value.label === "string" ? value.label : undefined,
        position: typeof value.position === "number" ? value.position : undefined,
        collapsed: typeof value.collapsed === "boolean" ? value.collapsed : undefined,
      });
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message : String(cause);
      diagnostics.push({ file: `${folder}/_category_.json`, code: "render-error", severity: "error", message: `The category file is not valid JSON, so the folder keeps its name: ${detail}` });
    }
  }
  return categories;
}

/** One page per tag listing the pages that carry it, and `/tags/` listing the tags. */
function tagPagesOf(pages: Page[], site: Site): Page[] {
  const byTag = new Map<string, Page[]>();
  for (const page of pages) {
    const tags = Array.isArray(page.data.tags) ? page.data.tags : [];
    for (const tag of tags) byTag.set(tag, [...(byTag.get(tag) ?? []), page]);
  }
  if (byTag.size === 0) return [];
  const listPage = (route: string, title: string, links: [string, string][]): Page => ({
    file: "",
    route,
    title,
    description: "",
    html: `<article class="markdown-body"><h1>${escapeHtml(title)}</h1>\n<ul>${links.map(([href, label]) => `<li><a href="${escapeHtml(site.href(href))}">${escapeHtml(label)}</a></li>`).join("")}</ul></article>`,
    headings: [],
    data: {},
    label: title,
    position: Infinity,
  });
  const tags = [...byTag.keys()].sort((a, b) => a.localeCompare(b));
  return [
    listPage("/tags/", site.config.strings.tags, tags.map((tag) => [tagRoute(tag), `${tag} (${byTag.get(tag)?.length ?? 0})`])),
    ...tags.map((tag) => listPage(tagRoute(tag), `${site.config.strings.tagged} “${tag}”`, (byTag.get(tag) ?? []).map((page) => [page.route, page.title]))),
  ];
}

/** The date of the file's last commit, or undefined outside git. */
function lastCommitDate(file: string): string | undefined {
  try {
    const date = execFileSync("git", ["log", "-1", "--format=%cs", "--", basename(file)], { cwd: dirname(file), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 10_000 }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;
  } catch {
    return undefined;
  }
}

/** The page files under `dir`, `/`-separated and sorted; names starting with `_` or `.` are skipped. */
function pageFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true, recursive: true })) {
    const path = relative(dir, join(entry.parentPath, entry.name)).split(sep).join("/");
    if (entry.isFile() && isPageFile(path) && !path.split("/").some((part) => part.startsWith("_") || part.startsWith("."))) found.push(path);
  }
  return found.sort();
}

/** `name.ext` → `name.<8 hex of its content's SHA-256>.ext`, so a file can be cached forever. */
function hashedName(name: string, content: string): string {
  const hash = createHash("sha256").update(content).digest("hex").slice(0, 8);
  return name.replace(/(\.[^.]+)$/, `.${hash}$1`);
}

/** Every page but those with `noindex`, with its last-updated date when known. */
function sitemap(pages: Page[], site: Site): string {
  const urls = pages
    .filter((page) => page.data.noindex !== true)
    .map((page) => `<url><loc>${escapeHtml(site.config.url + site.href(page.route))}</loc>${page.updated ? `<lastmod>${page.updated}</lastmod>` : ""}</url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/** Writes `name` at the top of the output unless the static folder already put one there. */
function writeUnlessGiven(outDir: string, name: string, content: () => string): void {
  if (!existsSync(join(outDir, name))) write(join(outDir, name), content());
}

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function write(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
