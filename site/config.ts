// The site's settings: defaults that build a `docs/` folder as it stands,
// overridden by the default export of `markengine.config.mjs` when present.

import { existsSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { SiteConfig, Strings } from "./types";

export const CONFIG_FILE = "markengine.config.mjs";

export const DEFAULT_STRINGS: Strings = {
  skipToContent: "Skip to content",
  menu: "Menu",
  showNavigation: "Show the navigation",
  search: "Search",
  searchSite: "Search the site",
  searchResults: "Search results",
  noResults: "No results",
  pages: "Pages",
  breadcrumbs: "Breadcrumbs",
  onThisPage: "On this page",
  tags: "Tags",
  tagged: "Tagged",
  editPage: "Edit this page",
  lastUpdated: "Last updated on",
  previousNext: "Previous and next pages",
  previous: "Previous",
  next: "Next",
  notFoundTitle: "Page not found",
  notFoundText: "Nothing lives at this address. Try the search, or the pages in the menu.",
  copy: "Copy",
  copied: "Copied",
  copyFailed: "Copy failed",
  theme: "Theme",
  themeAuto: "Auto",
  themeLight: "Light",
  themeDark: "Dark",
  themeHighContrast: "High contrast",
};

/** The settings of the site in `root`, with every path made absolute. */
export async function loadConfig(root: string, overrides: Partial<SiteConfig> = {}): Promise<SiteConfig> {
  const file = join(root, CONFIG_FILE);
  // The mtime in the URL makes a changed file a new module, so `dev` sees edits.
  const url = existsSync(file) ? `${pathToFileURL(file).href}?v=${statSync(file).mtimeMs}` : "";
  const loaded: Partial<SiteConfig> = url ? ((await import(url)).default ?? {}) : {};
  const config: SiteConfig = {
    title: basename(resolve(root)),
    description: "",
    lang: "en",
    url: "",
    baseUrl: "/",
    docsDir: "docs",
    outDir: "build",
    staticDir: "static",
    render: {},
    templates: {},
    editUrl: "",
    lastUpdated: false,
    search: true,
    headTags: [],
    ...loaded,
    ...overrides,
    strings: { ...DEFAULT_STRINGS, ...loaded.strings, ...overrides.strings },
  };
  config.baseUrl = `/${config.baseUrl.replace(/^\/+|\/+$/g, "")}/`.replace("//", "/");
  config.url = config.url.replace(/\/+$/, "");
  for (const key of ["docsDir", "outDir", "staticDir"] as const) config[key] = resolve(root, config[key]);
  return config;
}
