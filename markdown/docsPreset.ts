// The docs preset: every documentation feature of the renderer, switched on
// at once. Nothing in it trusts the document: style fences and raw HTML stay off.

import { headingAttributes, uniqueHeadingIds } from "./headings";
import { tableOfContents } from "./tableOfContents";
import type { HtmlRenderOptions } from "./renderers/html";

/** Render options for documentation pages; `overrides` win over each one. */
export function docsPreset(overrides: HtmlRenderOptions = {}): HtmlRenderOptions {
  return {
    wrapperClass: "markdown-body",
    blockState: false,
    externalLinks: true,
    headingAnchors: true,
    footnotes: "section",
    codeFrames: true,
    blockAttributes: true,
    tabs: true,
    transform: [headingAttributes(), uniqueHeadingIds(), tableOfContents()],
    ...overrides,
  };
}
