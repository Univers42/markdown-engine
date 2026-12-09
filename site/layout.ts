// The default page: plain functions `(page, site) → string`, each one
// replaceable from the config. Every value from a page is escaped here.
// The page reads and navigates with JavaScript off: the sidebar folders are
// <details>, and the narrow-screen menu is a checkbox and its label.

import { escapeHtml as esc } from "../renderCore";
import { trailTo } from "./nav";
import type { NavItem, Page, Site, Templates } from "./types";

export const defaultTemplates: Templates = {
  page: (page, site) => `<!DOCTYPE html>
<html lang="${esc(site.config.lang)}">
<head>
${site.templates.head(page, site)}
</head>
<body>
<a class="me-skip" href="#main">Skip to content</a>
${site.order.length > 1 ? `<input type="checkbox" id="me-menu" class="me-menu-toggle" aria-label="Show the navigation">\n` : ""}${site.templates.header(page, site)}
<div class="me-layout">
${site.templates.sidebar(page, site)}
<main id="main" class="me-main">
${site.templates.breadcrumbs(page, site)}${pageTitle(page)}${page.html}
${site.templates.pageFooter(page, site)}${site.templates.pager(page, site)}
</main>
${site.templates.toc(page, site)}
</div>
${site.templates.footer(page, site)}
</body>
</html>
`,
  head: (page, site) => {
    const title = page.route === "/" || page.title === site.config.title ? site.config.title : `${page.title} | ${site.config.title}`;
    const description = page.description || site.config.description;
    const { url } = site.config;
    const absolute = (path: string) => (url && path.startsWith("/") ? url + path : path);
    const image = typeof page.data.image === "string" ? absolute(site.href(page.data.image)) : "";
    const lines = [
      `<meta charset="utf-8">`,
      `<meta name="viewport" content="width=device-width, initial-scale=1">`,
      `<title>${esc(title)}</title>`,
      description ? `<meta name="description" content="${esc(description)}">` : "",
      url && page.file ? `<link rel="canonical" href="${esc(url + site.href(page.route))}">` : "",
      url && page.file ? `<meta property="og:url" content="${esc(url + site.href(page.route))}">` : "",
      `<meta property="og:type" content="website">`,
      `<meta property="og:title" content="${esc(page.title)}">`,
      description ? `<meta property="og:description" content="${esc(description)}">` : "",
      image ? `<meta property="og:image" content="${esc(image)}">\n<meta name="twitter:card" content="summary_large_image">` : "",
      page.data.noindex === true ? `<meta name="robots" content="noindex">` : "",
      // Applies the reader's chosen theme before the first paint.
      `<script>try{const t=localStorage.getItem("me-theme");if(t)document.documentElement.dataset.theme=t}catch{}</script>`,
      `<link rel="stylesheet" href="${esc(site.href(site.assets["markengine.css"] ?? "assets/markengine.css"))}">`,
      `<script src="${esc(site.href(site.assets["markengine.js"] ?? "assets/markengine.js"))}" defer></script>`,
      ...stringList(page.data.css).map((href) => `<link rel="stylesheet" href="${esc(site.href(href))}">`),
    ];
    return lines.filter(Boolean).join("\n");
  },
  header: (_page, site) =>
    `<header class="me-header">${site.order.length > 1 ? `<label for="me-menu" class="me-menu-button">Menu</label>` : ""}` +
    `<a class="me-brand" href="${esc(site.href(""))}">${esc(site.config.title)}</a>` +
    (site.config.search
      ? `<div class="me-search" role="search" data-index="${esc(site.href(site.assets["search-index.json"] ?? "assets/search-index.json"))}" data-empty="No results" hidden>` +
        `<input type="search" placeholder="Search" aria-label="Search the site" autocomplete="off"><ul aria-label="Search results"></ul></div>`
      : "") +
    `<button type="button" class="me-theme" hidden>Theme</button>` +
    `</header>`,
  footer: () => "",
  sidebar: (page, site) => {
    if (site.order.length < 2) return "";
    const open = new Set(trailTo(site.sidebar, page.route) ?? []);
    return `<nav class="me-sidebar" aria-label="Pages">\n${navList(site.sidebar, page, site, open)}\n</nav>`;
  },
  breadcrumbs: (page, site) => {
    const trail = trailTo(site.sidebar, page.route) ?? [];
    if (trail.length === 0) return "";
    const crumbs = trail.map((item) => `<li>${item.route ? `<a href="${esc(site.href(item.route))}">${esc(item.label)}</a>` : esc(item.label)}</li>`);
    return `<nav class="me-breadcrumbs" aria-label="Breadcrumbs"><ol>${crumbs.join("")}<li aria-current="page">${esc(page.label)}</li></ol></nav>\n`;
  },
  toc: (page) => {
    const entries = page.headings.filter((heading) => (heading.level === 2 || heading.level === 3) && heading.id);
    if (entries.length < 2) return "";
    const items = entries.map((heading) => `<li class="me-toc-${heading.level}"><a href="#${esc(heading.id ?? "")}">${esc(heading.text)}</a></li>`);
    return `<nav class="me-toc" aria-label="On this page"><p class="me-toc-title">On this page</p><ul>${items.join("")}</ul></nav>`;
  },
  pageFooter: (page, site) => {
    const parts: string[] = [];
    const tags = stringList(page.data.tags);
    if (tags.length > 0) {
      const links = tags.map((tag) => `<li><a href="${esc(site.href(tagRoute(tag)))}">${esc(tag)}</a></li>`);
      parts.push(`<ul class="me-tags" aria-label="Tags">${links.join("")}</ul>`);
    }
    if (site.config.editUrl && page.file) parts.push(`<a class="me-edit" href="${esc(site.config.editUrl + page.file)}">Edit this page</a>`);
    if (page.updated) parts.push(`<p class="me-updated">Last updated on <time datetime="${esc(page.updated)}">${esc(page.updated)}</time></p>`);
    return parts.length > 0 ? `<footer class="me-page-footer">${parts.join("\n")}</footer>\n` : "";
  },
  pager: (page, site) => {
    const at = site.order.indexOf(page);
    if (at < 0) return "";
    const link = (other: Page | undefined, rel: string, caption: string) =>
      other ? `<a class="me-pager-${rel}" rel="${rel}" href="${esc(site.href(other.route))}"><span>${caption}</span>${esc(other.label)}</a>` : "";
    const links = link(site.order[at - 1], "prev", "Previous") + link(site.order[at + 1], "next", "Next");
    return links ? `<nav class="me-pager" aria-label="Previous and next pages">${links}</nav>\n` : "";
  },
};

/** The page written to `404.html`; its links are absolute, so it works at any depth. */
export function notFoundPage(): Page {
  return {
    file: "",
    route: "/404.html",
    title: "Page not found",
    description: "",
    html: `<article class="markdown-body"><h1>Page not found</h1>\n<p>Nothing lives at this address. Try the search, or the pages in the menu.</p></article>`,
    headings: [],
    data: { noindex: true },
    label: "Page not found",
    position: Infinity,
  };
}

/** The route of a tag's page. */
export function tagRoute(tag: string): string {
  return `/tags/${encodeURIComponent(tag.toLowerCase().trim().replace(/\s+/g, "-"))}/`;
}

function navList(items: NavItem[], page: Page, site: Site, open: Set<NavItem>): string {
  const entries = items.map((item) => {
    const current = item.route === page.route ? ` aria-current="page"` : "";
    const link = item.route ? `<a href="${esc(site.href(item.route))}"${current}>${esc(item.label)}</a>` : `<span>${esc(item.label)}</span>`;
    if (!item.children) return `<li>${link}</li>`;
    const expanded = open.has(item) || current !== "" || item.collapsed === false ? " open" : "";
    return `<li><details${expanded}><summary>${link}</summary>${navList(item.children, page, site, open)}</details></li>`;
  });
  return `<ul>${entries.join("")}</ul>`;
}

/** The front-matter title as the page's `<h1>`, when the page has no `#` heading of its own. */
function pageTitle(page: Page): string {
  if (page.data.hide_title === true || page.headings.some((heading) => heading.level === 1)) return "";
  return `<h1 class="me-title">${esc(page.title)}</h1>\n`;
}

function stringList(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
