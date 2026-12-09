// The site's settings: defaults that build a `docs/` folder as it stands,
// overridden by the default export of `markengine.config.mjs` when present.

import { existsSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { SiteConfig } from "./types";

export const CONFIG_FILE = "markengine.config.mjs";

/** The settings of the site in `root`, with every path made absolute. */
export async function loadConfig(root: string, overrides: Partial<SiteConfig> = {}): Promise<SiteConfig> {
  const file = join(root, CONFIG_FILE);
  const loaded: Partial<SiteConfig> = existsSync(file) ? ((await import(pathToFileURL(file).href)).default ?? {}) : {};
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
    ...loaded,
    ...overrides,
  };
  config.baseUrl = `/${config.baseUrl.replace(/^\/+|\/+$/g, "")}/`.replace("//", "/");
  config.url = config.url.replace(/\/+$/, "");
  for (const key of ["docsDir", "outDir", "staticDir"] as const) config[key] = resolve(root, config[key]);
  return config;
}
