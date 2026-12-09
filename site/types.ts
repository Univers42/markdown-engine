// The site generator's shared types: its settings, a page, and the templates.

import type { Diagnostic } from "../markdown/diagnostics";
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
  /** Prefix of the "Edit this page" link; the page's path is appended. Empty: no link. */
  editUrl: string;
  /** `true` shows each page's last commit date, read from git. */
  lastUpdated: boolean;
  /** `false` builds no search index and shows no search box. Default true. */
  search: boolean;
  /** Raw HTML added at the end of every page's `<head>`: fonts, stylesheets, scripts. Not escaped. */
  headTags: string[];
  /** The interface's words, for a site not in English. The config may give only some. */
  strings: Strings;
}

/** Every word the layout and the browser script show or announce. */
export interface Strings {
  skipToContent: string;
  menu: string;
  showNavigation: string;
  search: string;
  searchSite: string;
  searchResults: string;
  noResults: string;
  pages: string;
  breadcrumbs: string;
  onThisPage: string;
  tags: string;
  tagged: string;
  editPage: string;
  lastUpdated: string;
  previousNext: string;
  previous: string;
  next: string;
  notFoundTitle: string;
  notFoundText: string;
  copy: string;
  copied: string;
  copyFailed: string;
  theme: string;
  themeAuto: string;
  themeLight: string;
  themeDark: string;
  themeHighContrast: string;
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
  /** The name in the sidebar: `sidebar_label`, else the title. */
  label: string;
  /** Order among its siblings: `sidebar_position`, else the file name's number prefix. */
  position: number;
  /** The last commit date, `YYYY-MM-DD`, when `lastUpdated` is on and git knows the file. */
  updated?: string;
}

/** A sidebar entry: a page, or a folder of entries that may have its own page. */
export interface NavItem {
  label: string;
  route?: string;
  position: number;
  /** Absent for a page; a folder's entries, sorted. */
  children?: NavItem[];
  collapsed?: boolean;
}

/** What a folder's `_category_.json` may say. */
export interface Category {
  label?: string;
  position?: number;
  collapsed?: boolean;
}

export interface Site {
  config: SiteConfig;
  pages: Page[];
  /** Built from the docs folder's tree. */
  sidebar: NavItem[];
  /** The pages in sidebar order, for previous and next. */
  order: Page[];
  templates: Templates;
  /** The URL of a file in the output folder, under the base URL. */
  href(path: string): string;
  /** The output path of each generated asset, its content hash in the name: `markengine.css` → `assets/markengine.1a2b3c4d.css`. */
  assets: Record<string, string>;
}

export type Template = (page: Page, site: Site) => string;

export interface Templates {
  page: Template;
  head: Template;
  header: Template;
  footer: Template;
  sidebar: Template;
  breadcrumbs: Template;
  toc: Template;
  pageFooter: Template;
  pager: Template;
}

export interface FileDiagnostic extends Diagnostic {
  /** The page's path in the docs folder; absent for a problem of the whole site. */
  file?: string;
}
