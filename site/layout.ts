// The default page: plain functions `(page, site) → string`, each one
// replaceable from the config. Every value from a page is escaped here.

import { escapeHtml as esc } from "../renderCore";
import type { Page, Templates } from "./types";

export const defaultTemplates: Templates = {
  page: (page, site) => `<!DOCTYPE html>
<html lang="${esc(site.config.lang)}">
<head>
${site.templates.head(page, site)}
</head>
<body>
<a class="me-skip" href="#main">Skip to content</a>
${site.templates.header(page, site)}
<main id="main" class="me-main">
${pageTitle(page)}${page.html}
</main>
${site.templates.footer(page, site)}
</body>
</html>
`,
  head: (page, site) => {
    const title = page.route === "/" || page.title === site.config.title ? site.config.title : `${page.title} | ${site.config.title}`;
    const description = page.description || site.config.description;
    const lines = [
      `<meta charset="utf-8">`,
      `<meta name="viewport" content="width=device-width, initial-scale=1">`,
      `<title>${esc(title)}</title>`,
      description ? `<meta name="description" content="${esc(description)}">` : "",
      `<link rel="stylesheet" href="${esc(site.href("assets/markengine.css"))}">`,
      ...stringList(page.data.css).map((href) => `<link rel="stylesheet" href="${esc(site.href(href))}">`),
    ];
    return lines.filter(Boolean).join("\n");
  },
  header: (_page, site) => `<header class="me-header"><a class="me-brand" href="${esc(site.href(""))}">${esc(site.config.title)}</a></header>`,
  footer: () => "",
};

/** The front-matter title as the page's `<h1>`, when the page has no `#` heading of its own. */
function pageTitle(page: Page): string {
  if (page.data.hide_title === true || page.headings.some((heading) => heading.level === 1)) return "";
  return `<h1 class="me-title">${esc(page.title)}</h1>\n`;
}

function stringList(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}
