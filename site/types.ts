// The site generator's shared types: its settings, a page, and the templates.

import type { HeadingEntry } from "../markdown/headings";
import type { HtmlRenderOptions } from "../markdown/renderers/html";
import type { FrontMatter } from "./frontMatter";

export interface SiteConfig {
  title: string;
  description: string;
  /** The page language, for `<html lang>`. */
  lang: string;
  /** The site's origin, such as `https://example.org`, for canonical links. Empty: none written. */
  url: string;
  /** The path the site is served under, starting and ending with `/`. */
  baseUrl: string;
  docsDir: string;
  outDir: string;
  /** Copied as it is into the output folder. */
  staticDir: string;
  /** Renderer options laid over the docs preset. */
  render: HtmlRenderOptions;
  /** Replacements for the default templates. */
  templates: Partial<Templates>;
}

export interface Page {
  /** Path in the docs folder, `/`-separated. */
  file: string;
  route: string;
  title: string;
  description: string;
  /** The rendered article. */
  html: string;
  headings: HeadingEntry[];
  data: FrontMatter;
}

export interface Site {
  config: SiteConfig;
  pages: Page[];
  templates: Templates;
  /** The URL of a file in the output folder, under the base URL. */
  href(path: string): string;
}

export type Template = (page: Page, site: Site) => string;

export interface Templates {
  page: Template;
  head: Template;
  header: Template;
  footer: Template;
}
