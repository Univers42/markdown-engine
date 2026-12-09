// The search index, built with the site: one entry per section (the text
// under each h2 or h3, or the top of the page), as plain text. The browser
// script fetches it on first use and matches every query word.
// ponytail: one JSON file for the whole site, each section capped at 1,000
// characters; split it into one file per top folder once a site's index
// grows past what one fetch should carry.

import type { Page } from "./types";

export interface SearchEntry {
  /** Page title. */
  t: string;
  /** Section heading; empty for the top of the page. */
  h: string;
  /** URL of the section, under the base URL. */
  u: string;
  /** Section text. */
  x: string;
}

const SECTION_CAP = 1000;
const SECTION_START = /<h[23] id="([^"]*)"[^>]*>/g;

/** One entry per section of each page; `href` puts a route under the base URL. */
export function searchIndex(pages: Page[], href: (path: string) => string): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const page of pages) {
    if (page.data.search === false) continue;
    const html = page.html.replace(/<a class="md-heading-anchor"[^>]*>[^<]*<\/a>/g, "");
    const starts = [...html.matchAll(SECTION_START)];
    const bounds = [0, ...starts.map((found) => found.index ?? 0), html.length];
    for (let index = 0; index + 1 < bounds.length; index++) {
      const chunk = html.slice(bounds[index], bounds[index + 1]);
      const id = index === 0 ? "" : starts[index - 1][1];
      const close = chunk.search(/<\/h[23]>/);
      const heading = index === 0 ? "" : plainText(chunk.slice(0, close));
      const text = plainText(index === 0 ? chunk : chunk.slice(close)).replace(index === 0 ? page.title : "", "").trim();
      if (heading === "" && text === "" && index > 0) continue;
      entries.push({ t: page.title, h: heading, u: href(page.route) + (id ? `#${id}` : ""), x: text.slice(0, SECTION_CAP) });
    }
  }
  return entries;
}

function plainText(html: string): string {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&")
    .replace(/\s+/g, " ")
    .trim();
}
