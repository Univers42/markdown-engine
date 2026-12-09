/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   parserInlineMatchers.ts                            :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/18 21:19:17 by dlesieur          #+#    #+#             */
/*   Updated: 2026/05/18 21:19:17 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

// Markdown parser — inline matcher definitions
import type { InlineNode } from "./ast";
import type {
  InlineMatchResult,
  InlineMatcher,
  InlineParser,
} from "./parserInlineTypes";
import { EMOJI_MAP } from "./parserEmoji";
import {
  findAutolinkClose,
  findClosingBracket,
  findClosingParen,
  nextIndexOf,
  nextMatchIndex,
  unclosableOpeners,
} from "./inlineScanMemo";
import { splitQuotedTitle } from "./blockLineMatchers";
import { findMatchingTaggedClose } from "./taggedSpanClose";
import { backtickRunEnd, findCodeSpanClose } from "./codeSpanClose";
import { hostnameFromUrl } from "./urlSugar";
import { normalizeInlineLinkHref } from "../inlineLinks";
import { normalizeInlineColorToken } from "../inlineColorTokens";
import { countSteps, countedIndexOf, indexOfSpan } from "./scanSteps";
import { parseWarningsActive, warnParse } from "./parseWarnings";

// CommonMark: every ASCII punctuation character is backslash-escapable.
const ESCAPABLE_PUNCTUATION = /[!-/:-@[-`{-~]/;

// A bare URL not already wrapped in `[]()` or `<>` — its href is the full URL,
// its visible label is the hostname (so it renders blue, not the "pure url").
// Trailing sentence punctuation is left outside the link. Two forms: fully
// schemed (`https://…`) and scheme-less `www.…` (normalized to https below).
export const BARE_URL_RE = /^https?:\/\/[^\s<>()[\]]+[^\s<>()[\].,;:!?'"]/;
export const BARE_WWW_RE = /^www\.[^\s<>()[\]]+[^\s<>()[\].,;:!?'"]/i;

// Sticky twins for the hot matcher path — matching at an offset without the
// `text.slice(pos)` allocation the anchored forms would force on every h/w char.
const BARE_URL_STICKY = /https?:\/\/[^\s<>()[\]]+[^\s<>()[\].,;:!?'"]/y;
const BARE_WWW_STICKY = /www\.[^\s<>()[\]]+[^\s<>()[\].,;:!?'"]/iy;
// Where a bare URL's run of characters stops, and the characters it never ends on.
const BARE_URL_STOP = /[\s<>()[\]]/g;
const BARE_URL_TRAILING = /[.,;:!?'"]/;
const EMOJI_STICKY = /:([a-zA-Z0-9_+-]+):/y;
// A name, then `| filter args` segments. Each segment opens on a literal `|` and its
// body can't hold one, so the match is linear (no nested-quantifier backtracking).
const VARIABLE_EXPR_RE = /^[ \t]*[A-Za-z_][\w.-]*[ \t]*(?:\|[^|{}\n]*)*$/;
const VARIABLE_MAX_EXPR = 256;

// Non-anchored twin of the two bare-URL matchers (leading `^` dropped) so the editor's
// live-render gate can ask "does this source contain a bare-URL shape anywhere?" — a
// scheme-less `www.…`/`https://…` must re-render while typing, but the char-class gate
// deliberately has no `.`/`/` trigger. Reuses the SAME patterns (not a lone `.`) so
// ordinary prose with sentence periods never over-triggers.
const BARE_URL_SHAPE_RE = new RegExp(
  `${BARE_URL_RE.source.slice(1)}|${BARE_WWW_RE.source.slice(1)}`,
  "i",
);

/** True when `text` contains a bare (scheme-less `www.` or fully-schemed) URL shape. */
export function containsBareUrlShape(text: string): boolean {
  return BARE_URL_SHAPE_RE.test(text);
}

function execSticky(re: RegExp, text: string, pos: number): RegExpExecArray | null {
  re.lastIndex = pos;
  const match = re.exec(text);
  countSteps(match === null ? 0 : match[0].length);
  return match;
}

// `{{NAME | filter:"arg"}}`. The close is searched within VARIABLE_MAX_EXPR chars and
// stops at a newline or `{`, so a stray `{{` in long prose costs O(256), not O(n).
function matchVariable(text: string, pos: number): InlineMatchResult | null {
  if (text.charCodeAt(pos + 1) !== 123) return null;
  const limit = Math.min(text.length - 1, pos + 2 + VARIABLE_MAX_EXPR);
  for (let i = pos + 2; i < limit; i++) {
    const code = text.charCodeAt(i);
    if (code === 10 || code === 123) return null;
    if (code !== 125) continue;
    if (text.charCodeAt(i + 1) !== 125) return null;
    const expr = text.slice(pos + 2, i);
    return VARIABLE_EXPR_RE.test(expr)
      ? { start: pos, end: i + 2, node: { type: "variable", expr } }
      : null;
  }
  return null;
}

function matchBareUrl(text: string, pos: number): InlineMatchResult | null {
  // Only at a boundary: never mid-word (e.g. "ahttps://") or after url-ish
  // chars — charCode test, this gate runs on every h/w in prose.
  if (pos > 0) {
    const prev = text.charCodeAt(pos - 1);
    if (isWordCode(prev) || prev === 64 || prev === 47 || prev === 46 || prev === 45) {
      return null;
    }
  }
  // Autolink only once the URL is followed by something (space/punctuation/text),
  // i.e. "on space" — a URL still at the caret's end stays plain text so typing it
  // isn't disrupted by an early collapse to the hostname label. A URL ends at the last
  // character of its run that is not trailing punctuation, so it reaches the end of the
  // text exactly when its run does and the last character is not trailing punctuation.
  // Asked before matching, with the run's stop memoised per scan, that answers every
  // later "http"/"www" in the run at once; matching first read the run again from each
  // of them (osionos#240 S1-9: quadratic, 171 ms for "www.;" x n at 64 KiB).
  if (
    nextMatchIndex(text, BARE_URL_STOP, pos) === -1 &&
    !BARE_URL_TRAILING.test(text[text.length - 1])
  ) {
    return null;
  }
  const match =
    execSticky(BARE_URL_STICKY, text, pos) ?? execSticky(BARE_WWW_STICKY, text, pos);
  if (!match) return null;
  const raw = match[0];
  // Scheme-less `www.` hosts resolve to https so the anchor label + href agree.
  const href = normalizeInlineLinkHref(raw);
  return {
    start: pos,
    end: pos + raw.length,
    node: { type: "link", href, children: [{ type: "text", value: hostnameFromUrl(href) }] },
  };
}

// Reversed link sugar `(text)[url]` — the inverse of standard `[text](url)`.
// Notion is forgiving: users type the brackets swapped by mistake. Only fires
// when a `)` is immediately followed by a `[…]` destination, so a plain
// `(parenthetical remark)` with no trailing `[…]` stays inert text.
function matchReversedLink(
  text: string,
  pos: number,
  parseInline: InlineParser,
): InlineMatchResult | null {
  if (text[pos] !== "(") return null;
  const parenClose = nextIndexOf(text, ")", pos + 1);
  if (parenClose === -1 || parenClose === pos + 1) return null; // no text, e.g. "()"
  if (text[parenClose + 1] !== "[") return null; // must be `(text)[…]`
  const bracketClose = nextIndexOf(text, "]", parenClose + 2);
  if (bracketClose === -1) return null;
  countSteps(bracketClose - parenClose - 2);
  const rawUrl = text.slice(parenClose + 2, bracketClose).trim();
  if (!rawUrl) return null; // `(text)[]` is not a link
  const label = text.slice(pos + 1, parenClose);
  return {
    start: pos,
    end: bracketClose + 1,
    node: {
      type: "link",
      href: normalizeInlineLinkHref(rawUrl),
      children: parseInline(label),
    },
  };
}

// Hoisted node factories for the `[` tag forms (shared by the composite matcher).
const makeTextColor = (color: string, children: InlineNode[]): InlineNode => ({
  type: "text_color",
  color,
  children,
});
const makeBackgroundColor = (color: string, children: InlineNode[]): InlineNode => ({
  type: "background_color",
  color,
  children,
});
// Code shows what was typed: `{{NOW}}` in a code span stays literal, in both spellings.
const literalVariable = (node: InlineNode): InlineNode =>
  node.type === "variable" ? { type: "text", value: `{{${node.expr}}}` } : node;
const makeCodeRich = (children: InlineNode[]): InlineNode => ({
  type: "code_rich",
  children: children.map(literalVariable),
});
const makeBold = (children: InlineNode[]): InlineNode => ({ type: "bold", children });
const makeItalic = (children: InlineNode[]): InlineNode => ({ type: "italic", children });
const makeStrikethrough = (children: InlineNode[]): InlineNode => ({
  type: "strikethrough",
  children,
});
const makeUnderline = (children: InlineNode[]): InlineNode => ({ type: "underline", children });
const makeHighlight = (children: InlineNode[]): InlineNode => ({ type: "highlight", children });

const PAGE_LINK_OPEN = "[[page:";

// `[[page:<id>]]`: the id runs to the first "]", which must be doubled.
function matchPageLink(text: string, pos: number): InlineMatchResult | null {
  if (!text.startsWith(PAGE_LINK_OPEN, pos)) return null;
  const idStart = pos + PAGE_LINK_OPEN.length;
  const close = nextIndexOf(text, "]", idStart);
  if (close <= idStart || text[close + 1] !== "]") return null;
  return {
    start: pos,
    end: close + 2,
    node: { type: "internal_link", pageId: text.slice(idStart, close) },
  };
}

/** `url "title"` split — the scan only runs when a trailing quote exists. */
function splitDestinationTitle(inside: string): { target: string; title?: string } {
  if (inside.charCodeAt(inside.length - 1) !== 34) return { target: inside };
  countSteps(inside.length);
  return splitQuotedTitle(inside) ?? { target: inside };
}

function matchStandardLink(
  text: string,
  pos: number,
  parseInline: InlineParser,
): InlineMatchResult | null {
  const labelClose = findClosingBracket(text, pos);
  if (labelClose === -1 || text[labelClose + 1] !== "(") return null;
  const parenClose = findClosingParen(text, labelClose + 1);
  if (parenClose === -1) return null;
  const label = text.slice(pos + 1, labelClose);
  const { target, title } = splitDestinationTitle(
    text.slice(labelClose + 2, parenClose).trim(),
  );
  return {
    start: pos,
    end: parenClose + 1,
    node: {
      type: "link",
      href: normalizeInlineLinkHref(target),
      title,
      children: parseInline(label),
    },
  };
}

function matchFootnoteRef(text: string, pos: number): InlineMatchResult | null {
  if (text[pos + 1] !== "^") return null;
  const close = nextIndexOf(text, "]", pos + 2);
  if (close === -1 || text[close + 1] === "(") return null;
  countSteps(close - pos - 2);
  const label = text.slice(pos + 2, close);
  if (!label || /\s/.test(label)) return null;
  return {
    start: pos,
    end: close + 1,
    node: { type: "footnote_ref", label },
  };
}

// `<https://…>` and `<name@host.tld>`. The close search stopped only at ">", then
// ran two regexes over the content, for every "<": "<" x n then ">" was quadratic
// (7 s at 128K chars), and the email regex backtracked over "<a@" + "b." x n + " >"
// (3.2 s). findAutolinkClose stops at the first whitespace or "<", which CommonMark
// forbids inside an autolink, so `<http://a b>` is now text.
function matchAutolink(text: string, pos: number): InlineMatchResult | null {
  const close = findAutolinkClose(text, pos + 1);
  if (close === -1) return null;
  countSteps(close - pos - 1);
  const isUrl = text.startsWith("http://", pos + 1) || text.startsWith("https://", pos + 1);
  const inner = text.slice(pos + 1, close);
  if (!isUrl && !isEmailAutolink(inner)) return null;
  return {
    start: pos,
    end: close + 1,
    node: { type: "link", href: isUrl ? inner : `mailto:${inner}`, children: [{ type: "text", value: inner }] },
  };
}

type InlineMatcherSpec = {
  firstChars: readonly string[];
  matcher: InlineMatcher;
};

function defineMatcher(
  firstChars: readonly string[],
  matcher: InlineMatcher,
): InlineMatcherSpec {
  return { firstChars, matcher };
}

function matchDelimited(
  text: string,
  pos: number,
  open: string,
  close: string,
  parseInline: InlineParser,
  factory: (children: InlineNode[]) => InlineNode,
): InlineMatchResult | null {
  if (!text.startsWith(open, pos)) return null;
  const start = pos + open.length;
  const end = nextIndexOf(text, close, start);
  if (end === -1 || end === start) return null;
  const inner = text.slice(start, end);
  return {
    start: pos,
    end: end + close.length,
    node: factory(parseInline(inner)),
  };
}

/**
 * Pandoc-style tight span (`~sub~` / `^sup^`): single-char delimiter, the inner
 * text may not contain whitespace or the delimiter, so prose like "x ~ y" and
 * "5 ^ 2" stays literal.
 */
function matchTightDelimited(
  text: string,
  pos: number,
  delim: string,
  parseInline: InlineParser,
  factory: (children: InlineNode[]) => InlineNode,
): InlineMatchResult | null {
  if (text[pos] !== delim || text[pos + 1] === delim) return null;
  let cursor = pos + 1;
  while (cursor < text.length) {
    const ch = text[cursor];
    if (ch === delim) break;
    if (ch === " " || ch === "\t" || ch === "\n") { countSteps(cursor - pos); return null; }
    cursor += 1;
  }
  countSteps(cursor - pos);
  if (cursor >= text.length || cursor === pos + 1) return null;
  return {
    start: pos,
    end: cursor + 1,
    node: factory(parseInline(text.slice(pos + 1, cursor))),
  };
}

// Paired inline HTML tags with a direct AST meaning — the HTML-fallback forms
// (`<sub>`, `<kbd>`, `<mark>`, `<u>`…) parse into the same nodes as their
// markdown sugar, so they render styled instead of leaking literal tags.
const INLINE_HTML_TAG_TO_NODE: Record<string, (children: InlineNode[]) => InlineNode> = {
  sub: (children) => ({ type: "subscript", children }),
  sup: (children) => ({ type: "superscript", children }),
  kbd: (children) => ({ type: "kbd", children }),
  mark: (children) => ({ type: "highlight", children }),
  ins: (children) => ({ type: "underline", children }),
  u: (children) => ({ type: "underline", children }),
  b: (children) => ({ type: "bold", children }),
  strong: (children) => ({ type: "bold", children }),
  i: (children) => ({ type: "italic", children }),
  em: (children) => ({ type: "italic", children }),
  del: (children) => ({ type: "strikethrough", children }),
  s: (children) => ({ type: "strikethrough", children }),
  strike: (children) => ({ type: "strikethrough", children }),
};

const INLINE_HTML_OPEN_RE = /^<([a-zA-Z]+)>/;

// Per-tag case-insensitive close-tag finders ("g" + lastIndex = an allocation-free
// case-insensitive indexOf; the naive text.toLowerCase() copied the whole string
// on every candidate "<").
const INLINE_HTML_CLOSE_RE: Record<string, RegExp> = Object.fromEntries(
  Object.keys(INLINE_HTML_TAG_TO_NODE).map((tag) => [tag, new RegExp(`</${tag}>`, "gi")]),
);

function matchInlineHtmlTag(
  text: string,
  pos: number,
  parseInline: InlineParser,
): InlineMatchResult | null {
  if (!isWordCode(text.charCodeAt(pos + 1))) return null; // "<" + letter only
  const open = INLINE_HTML_OPEN_RE.exec(text.slice(pos, pos + 12));
  if (!open) return null;
  const tag = open[1].toLowerCase();
  const factory = INLINE_HTML_TAG_TO_NODE[tag];
  if (!factory) return null;
  const close = nextMatchIndex(text, INLINE_HTML_CLOSE_RE[tag], pos + open[0].length);
  if (close === -1) return null;
  const inner = text.slice(pos + open[0].length, close);
  return {
    start: pos,
    end: close + tag.length + 3, // "</" + tag + ">"
    node: factory(parseInline(inner)),
  };
}

/** `<!-- … -->` consumes silently — comments never reach the rendered output. */
function matchInlineComment(text: string, pos: number): InlineMatchResult | null {
  if (!text.startsWith("<!--", pos)) return null;
  const close = nextIndexOf(text, "-->", pos + 4);
  if (close === -1) return null;
  return { start: pos, end: close + 3, node: null };
}

// ─── Reference links ──────────────────────────────────────────────────────────
//
// `[text][label]`, collapsed `[text][]`, shortcut `[text]`, and `![alt][label]`
// resolve against the document's `[label]: url "title"` definitions. The parser
// collects definitions before block parsing and scopes them here for the
// duration of one `parse()` call (parsing is synchronous, so a module slot is
// safe and keeps the matcher signature unchanged).

export interface InlineRefDefinition {
  href: string;
  title?: string;
}

let activeRefDefinitions: Map<string, InlineRefDefinition> | null = null;

export function setInlineRefDefinitions(
  definitions: Map<string, InlineRefDefinition> | null,
): void {
  activeRefDefinitions = definitions;
}

export function normalizeRefLabel(label: string): string {
  return label.trim().toLowerCase().replaceAll(/\s+/g, " ");
}

function lookupRefDefinition(label: string): InlineRefDefinition | null {
  if (!activeRefDefinitions) return null;
  return activeRefDefinitions.get(normalizeRefLabel(label)) ?? null;
}

// Without definitions the matchers still run under parseDocument, so that a
// reference to nothing is reported.
function refLookupWanted(): boolean {
  return activeRefDefinitions !== null || parseWarningsActive();
}

function warnUndefinedReference(label: string): null {
  warnParse(
    "undefined-reference",
    `The link reference "${label.trim()}" has no definition, so it is shown as plain text.`,
    undefined,
    `Define it on its own line: [${label.trim()}]: https://example.com`,
  );
  return null;
}

function matchReferenceLink(
  text: string,
  pos: number,
  parseInline: InlineParser,
): InlineMatchResult | null {
  if (text[pos] !== "[" || !refLookupWanted()) return null;
  const labelClose = findClosingBracket(text, pos);
  if (labelClose === -1) return null;
  if (text[labelClose + 1] === "(") return null; // inline `[text](url)` wins
  countSteps(labelClose - pos - 1);
  const textPart = text.slice(pos + 1, labelClose);
  let refLabel = textPart;
  let end = labelClose + 1;
  const explicitForm = text[labelClose + 1] === "[";
  if (explicitForm) {
    const refClose = nextIndexOf(text, "]", labelClose + 2);
    if (refClose === -1) return null;
    countSteps(refClose - labelClose - 2);
    const explicit = text.slice(labelClose + 2, refClose);
    if (explicit) refLabel = explicit; // `[text][]` collapses to the text
    end = refClose + 1;
  }
  const definition = lookupRefDefinition(refLabel);
  if (!definition) return explicitForm ? warnUndefinedReference(refLabel) : null;
  return {
    start: pos,
    end,
    node: {
      type: "link",
      href: definition.href,
      title: definition.title,
      children: parseInline(textPart),
    },
  };
}

function matchReferenceImage(
  text: string,
  pos: number,
): InlineMatchResult | null {
  if (text[pos] !== "!" || text[pos + 1] !== "[" || !refLookupWanted()) return null;
  const altClose = findClosingBracket(text, pos + 1);
  if (altClose === -1) return null;
  if (text[altClose + 1] === "(") return null; // inline `![alt](src)` wins
  countSteps(altClose - pos - 2);
  const alt = text.slice(pos + 2, altClose);
  let refLabel = alt;
  let end = altClose + 1;
  const explicitForm = text[altClose + 1] === "[";
  if (explicitForm) {
    const refClose = nextIndexOf(text, "]", altClose + 2);
    if (refClose === -1) return null;
    countSteps(refClose - altClose - 2);
    const explicit = text.slice(altClose + 2, refClose);
    if (explicit) refLabel = explicit;
    end = refClose + 1;
  }
  const definition = lookupRefDefinition(refLabel);
  if (!definition) return explicitForm ? warnUndefinedReference(refLabel) : null;
  return {
    start: pos,
    end,
    node: { type: "image", src: definition.href, alt, title: definition.title },
  };
}

// ─── Stacked emphasis (* and _) ───────────────────────────────────────────────
//
// * and _ are the only delimiters whose RUN LENGTH means something ("*", "**",
// "***", "****"…), and whose runs may close in parts ("***a** b*"). One resolver
// handles every combination; the dialect keeps the editor's mark mapping:
//   1 → italic · 2 → bold ("*") / underline ("_") · 3 → bold_italic ·
//   4+ → nested pairs, italic innermost when odd (so "****x****" is bold-in-bold
//   and "*****x*****" renders bold italic — no 4th style exists).
// An overlong opener leaves its surplus OUTSIDE the span as literal text
// ("***foo**" → *<strong>foo</strong>), matching CommonMark and the editor's
// pinned intermediate typing states.

type StackingMarker = "*" | "_";

const CODE_BACKSLASH = 92;
const CODE_BACKTICK = 96;

function runLengthAt(text: string, pos: number, ch: string): number {
  let end = pos;
  while (end < text.length && text[end] === ch) end += 1;
  countSteps(end - pos);
  return end - pos;
}

// Counts nothing: matchStackedEmphasis, its one caller, adds every run itself and
// batches the loop's into one countSteps (ADR 0068 D4).
function runLengthAtCode(text: string, pos: number, code: number): number {
  let end = pos;
  while (end < text.length && text.charCodeAt(end) === code) end += 1;
  return end - pos;
}

/** Out-of-range charCodeAt yields NaN — every comparison below stays false, so
 *  callers treat "before start"/"past end" explicitly where it matters. */
function isWhitespaceCode(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

function isBoundaryCode(code: number): boolean {
  return Number.isNaN(code) || isWhitespaceCode(code);
}

function isWordCode(code: number): boolean {
  return (
    (code >= 97 && code <= 122) ||
    (code >= 65 && code <= 90) ||
    (code >= 48 && code <= 57) ||
    code === 95
  );
}

function wrapEmphasis(
  marker: StackingMarker,
  take: number,
  children: InlineNode[],
): InlineNode {
  if (take === 1) return { type: "italic", children };
  if (take === 2)
    return marker === "*"
      ? { type: "bold", children }
      : { type: "underline", children };
  if (take === 3) return { type: "bold_italic", children };
  let node: InlineNode =
    take % 2 === 1
      ? { type: "italic", children }
      : wrapEmphasis(marker, 2, children);
  countSteps(Math.floor(take / 2) - (take % 2 === 1 ? 0 : 1));
  for (let pairs = Math.floor(take / 2) - (take % 2 === 1 ? 0 : 1); pairs > 0; pairs -= 1) {
    node = wrapEmphasis(marker, 2, [node]);
  }
  return node;
}

interface EmphasisSegment {
  content: string;
  take: number;
}

/** Skip a balanced backtick code span during the closer scan (code binds tighter). */
function skipCodeSpan(text: string, cursor: number): number {
  const ticks = runLengthAt(text, cursor, "`");
  const close = countedIndexOf(text, "`".repeat(ticks), cursor + ticks);
  return close === -1 ? cursor + ticks : close + ticks;
}

function matchStackedEmphasis(
  text: string,
  pos: number,
  parseInline: InlineParser,
): InlineMatchResult | null {
  const markerCode = text.charCodeAt(pos);
  const marker = text[pos] as StackingMarker;
  const isStar = markerCode === 42;
  if (pos > 0 && text.charCodeAt(pos - 1) === markerCode) return null; // run interior
  const openLen = runLengthAtCode(text, pos, markerCode);
  countSteps(openLen);
  const length = text.length;
  if (pos + openLen >= length) return null;
  if (isWhitespaceCode(text.charCodeAt(pos + openLen))) return null; // opener can't precede space
  if (!isStar && pos > 0 && isWordCode(text.charCodeAt(pos - 1))) return null; // no intraword _

  const failedSet = unclosableOpeners(text, marker);
  if (failedSet.has(pos)) return null;
  const firstMarker = text.indexOf(marker, pos + openLen);
  // The loop's scans and runs add here and are counted once after it.
  let scanned = indexOfSpan(text, marker, pos + openLen, firstMarker);
  if (firstMarker === -1) {
    countSteps(scanned);
    failedSet.add(pos);
    return null;
  }

  // Zero-alloc fast path for the dominant single-close case; `extraSegments`
  // only materializes when a run closes in parts ("***a** b*").
  let firstContent: string | null = null;
  let firstTake = 0;
  let extraSegments: EmphasisSegment[] | null = null;
  let remaining = openLen;
  let segStart = pos + openLen;
  let cursor = segStart;
  let matchEnd = -1;
  let depth = 0;
  const openersSeen: number[] = [];
  // The next "\\" and "`" at or after `cursor`, looked up again only once `cursor`
  // passes them (`cursor` never moves back). Rescanning at every candidate made a
  // run of unclosed openers cubic: "*a "×10000 took 45831 ms, 754 ms cached (node 22).
  // A cache per call still read to the end of a text with neither character once
  // per opener: "<*" x n cost 268,435,456 of 268,541,952 steps at 32K chars
  // (osionos#321). The scan memo shares the answer across openers.
  // -1: none left. -2: not looked for yet.
  let escapeAt = -2;
  let backtickAt = -2;

  while (cursor < length && remaining > 0) {
    // Native scans between marker candidates — an escape or a backtick before
    // the next marker is handled first, then the candidate run is classified.
    const next = text.indexOf(marker, cursor);
    scanned += indexOfSpan(text, marker, cursor, next);
    if (next === -1) break;
    // Whichever interruption comes FIRST wins — a backslash inside a code
    // span is not an escape, and vice versa.
    if (escapeAt !== -1 && escapeAt < cursor) {
      escapeAt = nextIndexOf(text, "\\", cursor);
    }
    if (backtickAt !== -1 && backtickAt < cursor) {
      backtickAt = nextIndexOf(text, "`", cursor);
    }
    const escape = escapeAt;
    const backtick = backtickAt;
    if (escape !== -1 && escape < next && (backtick === -1 || escape < backtick)) {
      cursor = escape + 2; // the escaped char may BE the marker — skip both
      continue;
    }
    if (backtick !== -1 && backtick < next) {
      cursor = skipCodeSpan(text, backtick); // code binds tighter
      continue;
    }
    cursor = next;

    const runLen = runLengthAtCode(text, cursor, markerCode);
    scanned += runLen;
    const before = text.charCodeAt(cursor - 1);
    const after = text.charCodeAt(cursor + runLen); // NaN past the end
    const canClose = !isWhitespaceCode(before) && (isStar || !isWordCode(after));
    const canOpen = !isBoundaryCode(after) && (isStar || !isWordCode(before));

    if (canClose && cursor > segStart && depth > 0) {
      depth -= 1; // pairs with an inner opener; stays in the content
      openersSeen.pop();
      cursor += runLen;
      continue;
    }
    if (canClose && cursor > segStart) {
      const take = remaining < runLen ? remaining : runLen;
      const content = text.slice(segStart, cursor);
      if (firstContent === null) {
        firstContent = content;
        firstTake = take;
      } else {
        (extraSegments ??= []).push({ content, take });
      }
      remaining -= take;
      cursor += take; // surplus closer marks stay in the stream
      matchEnd = cursor;
      segStart = cursor;
      continue;
    }
    if (canOpen) {
      depth += 1;
      openersSeen.push(cursor);
    }
    cursor += runLen;
  }
  countSteps(scanned);

  if (firstContent === null || firstContent.length === 0) {
    failedSet.add(pos);
    countSteps(openersSeen.length);
    for (let i = 0; i < openersSeen.length; i++) {
      failedSet.add(openersSeen[i]);
    }
    return null;
  }

  let node = wrapEmphasis(marker, firstTake, parseInline(firstContent));
  let consumed = firstTake;
  if (extraSegments) {
    countSteps(extraSegments.length);
    for (const segment of extraSegments) {
      node = wrapEmphasis(marker, segment.take, [
        node,
        ...parseInline(segment.content),
      ]);
      consumed += segment.take;
    }
  }

  // Surplus opener marks stay OUTSIDE as literal text via the start offset.
  return { start: pos + (openLen - consumed), end: matchEnd, node };
}

function matchTaggedInlineColor(
  text: string,
  pos: number,
  tag: "color" | "bg",
  parseInline: InlineParser,
  factory: (color: string, children: InlineNode[]) => InlineNode,
): InlineMatchResult | null {
  const opener = `[${tag}=`;
  if (!text.startsWith(opener, pos)) return null;

  const bracketEnd = nextIndexOf(text, "]", pos + opener.length);
  if (bracketEnd === -1) return null;

  const openLength = bracketEnd - pos + 1;
  const start = pos + openLength;
  const closeTag = `[/${tag}]`;
  const end = findMatchingTaggedClose(text, start, tag, true);
  if (end === -1 || end === start) return null;

  // The color lands in a style="" attribute, and page text is written by other
  // members: an unchecked value like `red" onanimationstart="…` was stored XSS.
  // Only hex and the known aliases parse; anything else stays literal text.
  countSteps(bracketEnd - pos - opener.length);
  const color = normalizeInlineColorToken(text.slice(pos + opener.length, bracketEnd));
  if (!color) return null;
  const inner = text.slice(start, end);
  return {
    start: pos,
    end: end + closeTag.length,
    node: factory(color, parseInline(inner)),
  };
}

function matchTaggedInlineChildren(
  text: string,
  pos: number,
  tag: string,
  parseInline: InlineParser,
  factory: (children: InlineNode[]) => InlineNode,
): InlineMatchResult | null {
  const openTag = `[${tag}]`;
  if (!text.startsWith(openTag, pos)) return null;

  const start = pos + openTag.length;
  const closeTag = `[/${tag}]`;
  const end = findMatchingTaggedClose(text, start, tag, false);
  if (end === -1 || end === start) return null;

  const inner = text.slice(start, end);
  return {
    start: pos,
    end: end + closeTag.length,
    node: factory(parseInline(inner)),
  };
}

function isEmailWhitespace(code: number): boolean {
  return (
    code === 32 ||
    (code >= 9 && code <= 13) ||
    code === 0xa0 ||
    code === 0x1680 ||
    (code >= 0x2000 && code <= 0x200a) ||
    code === 0x2028 ||
    code === 0x2029 ||
    code === 0x202f ||
    code === 0x205f ||
    code === 0x3000 ||
    code === 0xfeff
  );
}

/**
 * Linear single-pass validation for email autolinks (<user@domain.tld>).
 * Strictly linear (no backtracking) equivalent of /^[^\s@]+@[^\s@]+\.[^\s@]+$/.
 */
export function isEmailAutolink(s: string): boolean {
  if (!s || s.length < 5) return false;
  let at = -1;
  let hasValidDot = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    if (isEmailWhitespace(ch)) return false;
    if (ch === 64) {
      if (at !== -1) return false;
      at = i;
    } else if (ch === 46) {
      if (at !== -1 && i >= at + 2 && i <= s.length - 2) {
        hasValidDot = true;
      }
    }
  }
  return at >= 1 && hasValidDot;
}

export function createInlineDispatch(
  parseInline: InlineParser,
): Record<string, InlineMatcher[]> {
  const specs: InlineMatcherSpec[] = [
    defineMatcher(["\\"], (text, pos) => {
      if (text[pos] !== "\\" || pos + 1 >= text.length) return null;
      const next = text[pos + 1];
      // CommonMark: any ASCII punctuation character can be backslash-escaped.
      if (ESCAPABLE_PUNCTUATION.test(next)) {
        return {
          start: pos,
          end: pos + 2,
          node: { type: "text", value: next },
        };
      }
      return null;
    }),
    defineMatcher(["`"], (text, pos) => {
      if (text[pos] !== "`") return null;
      const i = backtickRunEnd(text, pos);
      const ticks = i - pos;
      const closeIdx = findCodeSpanClose(text, i, ticks);
      if (closeIdx === -1) return null;
      let value = text.slice(i, closeIdx);
      if (value.includes("\n")) value = value.replaceAll("\n", " ");
      // CommonMark strips ONE framing space pair (charCode fast path — this
      // runs for every code span).
      if (
        value.length > 2 &&
        value.charCodeAt(0) === 32 &&
        value.charCodeAt(value.length - 1) === 32
      ) {
        value = value.slice(1, -1);
      }
      return {
        start: pos,
        end: closeIdx + ticks,
        node: { type: "code", value },
      };
    }),
    defineMatcher(["$"], (text, pos) => {
      if (text[pos] !== "$") return null;
      // `$$body$$` inside a line: the same node as `$body$`, so a display
      // formula that shares its line with text is kept instead of dropped.
      const width = text[pos + 1] === "$" ? 2 : 1;
      const close = countedIndexOf(text, "$".repeat(width), pos + width);
      if (close === -1) return null;
      const value = text.slice(pos + width, close);
      if (value.trim() === "") return null;
      return {
        start: pos,
        end: close + width,
        node: { type: "math_inline", value: width === 2 ? value.trim() : value },
      };
    }),
    defineMatcher(["!"], matchReferenceImage),
    defineMatcher(["!"], (text, pos) => {
      if (text[pos] !== "!" || text[pos + 1] !== "[") return null;
      const altClose = findClosingBracket(text, pos + 1);
      if (altClose === -1 || text[altClose + 1] !== "(") return null;
      const parenClose = findClosingParen(text, altClose + 1);
      if (parenClose === -1) return null;
      const alt = text.slice(pos + 2, altClose);
      const { target: src, title } = splitDestinationTitle(
        text.slice(altClose + 2, parenClose).trim(),
      );
      return {
        start: pos,
        end: parenClose + 1,
        node: { type: "image", src, alt, title },
      };
    }),
    // One `[` matcher, dispatched on the SECOND char so a bracket tries only
    // the 1-2 tag forms it could possibly be (was: 12 matchers probed in turn).
    // Priority is unchanged: tag forms → [[page:]] → [text](url) → [^fn] → ref.
    defineMatcher(["["], (text, pos) => {
      const second = text.charCodeAt(pos + 1);
      let tagged: InlineMatchResult | null = null;
      switch (second) {
        case 99: // c → [color=…] / [code]
          tagged =
            matchTaggedInlineColor(text, pos, "color", parseInline, makeTextColor) ??
            matchTaggedInlineChildren(text, pos, "code", parseInline, makeCodeRich);
          break;
        case 98: // b → [bg=…] / [b]
          tagged =
            matchTaggedInlineColor(text, pos, "bg", parseInline, makeBackgroundColor) ??
            matchTaggedInlineChildren(text, pos, "b", parseInline, makeBold);
          break;
        case 105: // i
          tagged = matchTaggedInlineChildren(text, pos, "i", parseInline, makeItalic);
          break;
        case 115: // s
          tagged = matchTaggedInlineChildren(text, pos, "s", parseInline, makeStrikethrough);
          break;
        case 117: // u
          tagged = matchTaggedInlineChildren(text, pos, "u", parseInline, makeUnderline);
          break;
        case 109: // m → [mark]
          tagged = matchTaggedInlineChildren(text, pos, "mark", parseInline, makeHighlight);
          break;
        case 91: // [ → [[page:id]]
          tagged = matchPageLink(text, pos);
          break;
        default:
          break;
      }
      return (
        tagged ??
        matchStandardLink(text, pos, parseInline) ??
        matchFootnoteRef(text, pos) ??
        matchReferenceLink(text, pos, parseInline)
      );
    }),
    defineMatcher([":"], (text, pos) => {
      if (text[pos] !== ":") return null;
      const match = execSticky(EMOJI_STICKY, text, pos);
      if (!match) return null;
      const name = match[1];
      const emoji = EMOJI_MAP[name];
      if (!emoji) return null;
      return {
        start: pos,
        end: pos + match[0].length,
        node: { type: "emoji", value: emoji, raw: name },
      };
    }),
    defineMatcher(["{"], matchVariable),
    defineMatcher(["="], (text, pos) =>
      matchDelimited(text, pos, "==", "==", parseInline, (children) => ({
        type: "highlight",
        children,
      })),
    ),
    defineMatcher(["*", "_"], (text, pos) =>
      matchStackedEmphasis(text, pos, parseInline),
    ),
    defineMatcher(["~"], (text, pos) =>
      matchDelimited(text, pos, "~~", "~~", parseInline, (children) => ({
        type: "strikethrough",
        children,
      })) ?? matchTightDelimited(text, pos, "~", parseInline, (children) => ({
        type: "subscript",
        children,
      })),
    ),
    defineMatcher(["^"], (text, pos) =>
      matchTightDelimited(text, pos, "^", parseInline, (children) => ({
        type: "superscript",
        children,
      })),
    ),
    defineMatcher(["|"], (text, pos) =>
      matchDelimited(text, pos, "||", "||", parseInline, (children) => ({
        type: "spoiler",
        children,
      })),
    ),
    defineMatcher(["<"], matchInlineComment),
    defineMatcher(["<"], (text, pos) => {
      const br = /^<br\s*\/?>/i.exec(text.slice(pos, pos + 8));
      if (!br) return null;
      return {
        start: pos,
        end: pos + br[0].length,
        node: { type: "line_break" },
      };
    }),
    defineMatcher(["<"], (text, pos) => matchInlineHtmlTag(text, pos, parseInline)),
    defineMatcher(["<"], matchAutolink),
    defineMatcher(["("], (text, pos) => matchReversedLink(text, pos, parseInline)),
    defineMatcher(["h", "w"], matchBareUrl),
  ];

  const dispatch: Record<string, InlineMatcher[]> = {};
  for (const spec of specs) {
    for (const firstChar of spec.firstChars) {
      dispatch[firstChar] ??= [];
      dispatch[firstChar].push(spec.matcher);
    }
  }

  return dispatch;
}
