// `markengine build`: every page of the docs folder rendered through the docs
// preset into `<outDir>/<route>/index.html`, the static folder copied, and
// every problem returned as a diagnostic with its file. Nothing here throws
// for a bad page: the page is reported and the rest of the site still builds.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import type { Diagnostic } from "../markdown/diagnostics";
import { docsPreset } from "../markdown/docsPreset";
import { parseDocument } from "../markdown/document";
import { renderDocument } from "../markdown/renderers/renderDocument";
import markengineCss from "../styles/markengine.css";
import darkCss from "../styles/themes/dark.css";
import highContrastCss from "../styles/themes/high-contrast.css";
import lightCss from "../styles/themes/light.css";
import siteCss from "./site.css";
import { loadConfig } from "./config";
import { parseFrontMatter, type FrontMatter } from "./frontMatter";
import { defaultTemplates } from "./layout";
import type { Page, Site, SiteConfig } from "./types";
import { isPageFile, outputFileOf, routeOf } from "./routes";

export interface FileDiagnostic extends Diagnostic {
  /** The page's path in the docs folder; absent for a problem of the whole site. */
  file?: string;
}

export interface BuildResult {
  config: SiteConfig;
  pages: Page[];
  diagnostics: FileDiagnostic[];
  /** Page sources by file, for printing diagnostics with their line. */
  sources: Map<string, string>;
}

/** Builds the site in `root`. */
export async function build(root: string, overrides: Partial<SiteConfig> = {}): Promise<BuildResult> {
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
  const site = siteOf(config, pages);
  rmSync(config.outDir, { recursive: true, force: true });
  if (existsSync(config.staticDir)) cpSync(config.staticDir, config.outDir, { recursive: true });
  write(join(config.outDir, "assets", "markengine.css"), [markengineCss, lightCss, darkCss, highContrastCss, siteCss].join("\n"));
  for (const page of pages) write(join(config.outDir, outputFileOf(page.route)), site.templates.page(page, site));
  return { config, pages, diagnostics, sources };
}

function renderPage(file: string, source: string, config: SiteConfig, diagnostics: FileDiagnostic[]): Page | undefined {
  const parsed = parseDocument(source);
  const rendered = renderDocument(parsed.blocks, docsPreset({ styleBlocks: true, ...config.render, frontMatter: parseFrontMatter }));
  for (const diagnostic of [...parsed.diagnostics, ...rendered.diagnostics]) diagnostics.push({ ...diagnostic, file });
  const data = (rendered.frontMatter?.data ?? {}) as FrontMatter;
  if (data.draft === true) return undefined;
  const h1 = rendered.headings.find((heading) => heading.level === 1)?.text;
  return {
    file,
    route: routeOf(file, data.slug),
    title: text(data.title) || h1 || posix.basename(file).replace(/\.[^.]+$/, ""),
    description: text(data.description),
    html: rendered.html,
    headings: rendered.headings,
    data,
  };
}

function siteOf(config: SiteConfig, pages: Page[]): Site {
  return {
    config,
    pages,
    templates: { ...defaultTemplates, ...config.templates },
    href: (path) => (/^[a-z][a-z\d+.-]*:/i.test(path) ? path : config.baseUrl + path.replace(/^\/+/, "")),
  };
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

function text(value: unknown): string {
  return typeof value === "string" || typeof value === "number" ? String(value) : "";
}

function write(file: string, content: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}
