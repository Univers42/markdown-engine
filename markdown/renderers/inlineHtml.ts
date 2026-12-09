/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   inlineHtml.ts                                      :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/18 21:19:17 by dlesieur          #+#    #+#             */
/*   Updated: 2026/05/18 21:19:17 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

import type { InlineNode } from "../ast";
import {
  getInlineBackgroundCss,
  getInlineCodeCss,
  getInlineTextColorCss,
  shouldSuppressInlineBackground,
  unwrapCodeRichStyles,
} from "./inlineStyleHelpers";
import { escapeHtml, isExternalUrl, sanitizeUrl } from "../../renderCore";
import { LINK_EDIT_TOOLTIP, isLinkMention, mentionFaviconSrc, mentionHost } from "../linkMention";
import { renderHtmlElementToHtml } from "./htmlSubset";

export interface InlineHtmlOptions {
  classPrefix?: string;
  editorChrome?: boolean;
  externalLinks?: boolean;
  resolveInternalLinkTitle?: (pageId: string) => { title: string; icon?: string } | null;
  renderInlineMath?: (source: string) => string;
  // The block renderer's math hook, made safe: HTML, or undefined for the source.
  math?: (source: string) => string | undefined;
  renderInlineMathAsSource?: boolean;
  // When set, links render as their raw `[text](url)` source instead of an <a> —
  // the inline "reveal" the editor's Ctrl/Cmd-click link editor toggles on, so a
  // link can be edited as markdown in place (symmetric to renderInlineMathAsSource).
  renderLinkAsSource?: boolean;
  // `{{expr}}` → its display value. null (or no resolver) keeps the literal source,
  // so an unknown name in pasted Vue/Jinja text is shown unchanged.
  resolveVariable?: (expr: string) => ResolvedVariable | null;
  // The block renderer's override hook: its HTML for the node, or undefined
  // for the default. Absent, a node costs one comparison.
  override?: (node: InlineNode, renderDefault: () => string, renderChildren: () => string) => string | undefined;
  // The block renderer's styling hook, asked for links, images and code:
  // `cls` and `attrs` are escaped and space-prefixed, ready to write.
  styleOf?: (node: InlineNode, reserved: readonly string[]) => { cls: string; attrs: string };
  // The footnote section's link for a reference; undefined keeps the default.
  footnoteRef?: (label: string) => string | undefined;
}

export interface ResolvedVariable {
  text: string;
  error?: string;
}

const DEFAULT_INLINE_HTML_OPTIONS: Required<
  Pick<InlineHtmlOptions, "classPrefix" | "editorChrome" | "externalLinks">
> = {
  classPrefix: "md",
  editorChrome: true,
  externalLinks: true,
};

type ResolvedInlineHtmlOptions = InlineHtmlOptions & typeof DEFAULT_INLINE_HTML_OPTIONS;

export function renderInlineNodesToHtml(nodes: InlineNode[], options: InlineHtmlOptions = {}): string {
  const o = { ...DEFAULT_INLINE_HTML_OPTIONS, ...options };
  let html = "";
  for (const node of nodes) {
    html += renderInlineNodeToHtml(node, o);
  }
  return html;
}

function renderChildren(nodes: InlineNode[], options: ResolvedInlineHtmlOptions): string {
  return renderInlineNodesToHtml(nodes, options);
}

function renderCodeRich(node: Extract<InlineNode, { type: "code_rich" }>, options: ResolvedInlineHtmlOptions): string {
  const { nodes: codeChildren, textColor, backgroundColor } = unwrapCodeRichStyles(node.children);
  const style = getInlineCodeCss(textColor, backgroundColor);
  return `<code class="inline-code" data-inline-type="code" style="${esc(style)}">${renderChildren(codeChildren, options)}</code>`;
}

export function inlineNodesToPlainText(nodes: InlineNode[]): string {
  return nodes
    .map((n) => {
      if (n.type === "text" || n.type === "code" || n.type === "emoji") return n.value;
      if (n.type === "variable") return `{{${n.expr}}}`;
      if ("children" in n && Array.isArray(n.children)) return inlineNodesToPlainText(n.children);
      return "";
    })
    .join("");
}

const LINK_RESERVED: readonly string[] = ["href", "title", "target", "rel", "data-link-mention"];
const IMAGE_RESERVED: readonly string[] = ["src", "alt", "title"];
const CODE_RESERVED: readonly string[] = ["style", "data-inline-type"];

function renderLink(node: Extract<InlineNode, { type: "link" }>, options: ResolvedInlineHtmlOptions): string {
  // Raw-source reveal: emit the editable `[text](url)` markdown (node.href is the
  // source-truth href, so an empty `[label]()` round-trips instead of becoming `#`).
  if (options.renderLinkAsSource) {
    const title = node.title ? ` "${node.title}"` : "";
    return esc(`[${inlineNodesToPlainText(node.children)}](${node.href}${title})`);
  }
  const href = sanitizeUrl(node.href);
  const isMention = isLinkMention(node.title);
  // A chip promises "this is that site". With credentials in the URL or a non-http scheme
  // it cannot keep that promise (`https://google.com@evil.example/`), so it is not a link.
  if (isMention && mentionHost(href) === "") return renderChildren(node.children, options);
  const style = options.styleOf?.(node, LINK_RESERVED);
  const classes = [options.editorChrome ? "editor-link" : "", isMention ? "editor-link-mention" : "", style?.cls.slice(1) ?? ""].filter(Boolean).join(" ");
  const attrs = [
    `href="${esc(href || "#")}"`,
    linkTitleAttr(node.title, href, options),
    classes ? `class="${classes}"` : "",
    isMention ? 'data-link-mention="true"' : "",
    options.externalLinks && isExternalUrl(href) ? 'target="_blank" rel="noopener noreferrer"' : "",
    style?.attrs.slice(1) ?? "",
  ].filter(Boolean).join(" ");
  const suffix = options.editorChrome ? "\u200B" : "";
  const favicon = isMention ? renderMentionFavicon(href) : "";
  return `<a ${attrs}>${favicon}${renderChildren(node.children, options)}</a>${suffix}`;
}

// The reserved mention marker is never shown as a tooltip: the host is.
function linkTitleAttr(title: string | undefined, href: string, options: ResolvedInlineHtmlOptions): string {
  if (isLinkMention(title)) {
    const host = mentionHost(href);
    return host ? `title="${esc(host)}"` : "";
  }
  if (title) return `title="${esc(title)}"`;
  return options.editorChrome ? `title="${LINK_EDIT_TOOLTIP}"` : "";
}

// Size comes from CSS (tokens), not attributes, so a failed load collapses to nothing.
function renderMentionFavicon(href: string): string {
  const src = mentionFaviconSrc(href);
  return src ? `<img class="editor-link-favicon" data-link-favicon="true" src="${esc(src)}" alt="" loading="lazy" />` : "";
}

function renderInternalLink(node: Extract<InlineNode, { type: "internal_link" }>, options: ResolvedInlineHtmlOptions): string {
  const resolved = options.resolveInternalLinkTitle?.(node.pageId);
  const title = resolved?.title || node.pageId;
  const icon = resolved?.icon ? `<span style="margin-right:4px">${esc(resolved.icon)}</span>` : "";
  const suffix = options.editorChrome ? "\u200B" : "";
  return `<span class="editor-mention page-mention-placeholder" data-page-id="${esc(node.pageId)}" contenteditable="false">${icon}${esc(title)}</span>${suffix}`;
}

// Atomic like a page mention: the editor reads `data-var-expr` back, never the text.
function renderVariable(node: Extract<InlineNode, { type: "variable" }>, options: ResolvedInlineHtmlOptions): string {
  const source = `{{${node.expr}}}`;
  const resolved = options.resolveVariable?.(node.expr);
  if (!resolved) return esc(source);
  const cls = `${options.classPrefix}-variable${resolved.error ? ` ${options.classPrefix}-variable-error` : ""}`;
  const title = resolved.error ? `${source} — ${resolved.error}` : source;
  const suffix = options.editorChrome ? "\u200B" : "";
  return `<span class="${cls}" data-inline-type="variable" data-var-expr="${esc(node.expr)}" contenteditable="false" title="${esc(title)}">${esc(resolved.text)}</span>${suffix}`;
}

// sanitizeUrl drops every non-http(s) scheme, which would blank an uploaded / pasted
// / lucide-derived asset. `data:image/*` is safe in an <img src> (SVG loaded via <img>
// cannot run scripts), so allow the image data-URI explicitly for inline media.
function sanitizeInlineImageSrc(value: string): string {
  const trimmed = value.trim();
  if (/^data:image\//i.test(trimmed)) return trimmed;
  return sanitizeUrl(trimmed);
}

function renderImage(node: Extract<InlineNode, { type: "image" }>, options: ResolvedInlineHtmlOptions): string {
  const src = sanitizeInlineImageSrc(node.src);
  const title = node.title ? ` title="${esc(node.title)}"` : "";
  if (!src) return "";
  const style = options.styleOf?.(node, IMAGE_RESERVED);
  const extra = style ? `${style.cls ? ` class="${style.cls.slice(1)}"` : ""}${style.attrs}` : "";
  return `<img src="${esc(src)}" alt="${esc(node.alt)}"${title}${extra} />`;
}

function renderCode(node: Extract<InlineNode, { type: "code" }>, options: ResolvedInlineHtmlOptions): string {
  const style = options.styleOf?.(node, CODE_RESERVED);
  return `<code class="inline-code${style?.cls ?? ""}" data-inline-type="code" style="${getInlineCodeCss()}"${style?.attrs ?? ""}>${esc(node.value)}</code>`;
}

function renderInlineMath(node: Extract<InlineNode, { type: "math_inline" }>, options: ResolvedInlineHtmlOptions): string {
  if (options.renderInlineMathAsSource) return esc(`$${node.value}$`);
  const html = options.math?.(node.value);
  if (html !== undefined) return `<span class="${options.classPrefix}-math-inline">${html}</span>`;
  const rendered = options.renderInlineMath?.(node.value);
  if (rendered) return `<span class="math-inline" data-inline-type="math_inline" data-inline-math-source="${esc(node.value)}" contenteditable="false">${rendered}</span>`;
  return `<span class="${options.classPrefix}-math-inline">${esc(node.value)}</span>`;
}

function renderInlineNodeToHtml(node: InlineNode, options: ResolvedInlineHtmlOptions): string {
  if (options.override !== undefined) {
    const custom = options.override(
      node,
      () => renderInlineNodeByDefault(node, options),
      () => ("children" in node ? renderChildren(node.children, options) : ""),
    );
    if (custom !== undefined) return custom;
  }
  return renderInlineNodeByDefault(node, options);
}

function renderInlineNodeByDefault(node: InlineNode, options: ResolvedInlineHtmlOptions): string {
  switch (node.type) {
    case "text":
      return esc(node.value);
    case "bold":
      return `<strong>${renderChildren(node.children, options)}</strong>`;
    case "italic":
      return `<em style="font-style:italic">${renderChildren(node.children, options)}</em>`;
    case "bold_italic":
      return `<strong><em style="font-style:italic">${renderChildren(node.children, options)}</em></strong>`;
    case "strikethrough":
      return `<del style="text-decoration-color:currentColor">${renderChildren(node.children, options)}</del>`;
    case "underline":
      return `<u>${renderChildren(node.children, options)}</u>`;
    case "text_color":
      return `<span data-inline-type="text_color" data-inline-color="${esc(node.color)}" style="${esc(getInlineTextColorCss(node.color))}">${renderChildren(node.children, options)}</span>`;
    case "background_color":
      return `<span data-inline-type="background_color" data-inline-color="${esc(node.color)}" style="${esc(getInlineBackgroundCss(node.color, shouldSuppressInlineBackground(node.children)))}">${renderChildren(node.children, options)}</span>`;
    case "code_rich":
      return renderCodeRich(node, options);
    case "code":
      return renderCode(node, options);
    case "link":
      return renderLink(node, options);
    case "internal_link":
      return renderInternalLink(node, options);
    case "image":
      return renderImage(node, options);
    case "highlight":
      return `<mark>${renderChildren(node.children, options)}</mark>`;
    case "subscript":
      return `<sub>${renderChildren(node.children, options)}</sub>`;
    case "superscript":
      return `<sup>${renderChildren(node.children, options)}</sup>`;
    case "kbd":
      return `<kbd>${renderChildren(node.children, options)}</kbd>`;
    case "spoiler":
      return `<span class="${options.classPrefix}-spoiler" data-inline-type="spoiler">${renderChildren(node.children, options)}</span>`;
    case "line_break":
      return "<br />";
    default:
      return renderRareInlineNode(node, options);
  }
}

// The node types prose rarely holds, kept off the main switch: grouping five
// wrapper cases there instead made inline HTML 6.1% slower (paired A/B, 40
// pairs, 2026-11-18); here only these types pay the second dispatch.
function renderRareInlineNode(node: InlineNode, options: ResolvedInlineHtmlOptions): string {
  switch (node.type) {
    case "math_inline":
      return renderInlineMath(node, options);
    case "emoji":
      return node.value;
    case "variable":
      return renderVariable(node, options);
    case "footnote_ref":
      return options.footnoteRef?.(node.label) ?? `<sup>[${esc(node.label)}]</sup>`;
    case "html_element":
      return renderHtmlElementToHtml(node, (child) => renderInlineNodeToHtml(child, options), options.externalLinks);
    default:
      return "";
  }
}

function esc(s: string): string {
  return escapeHtml(s);
}
