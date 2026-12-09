/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   parserBlockQuote.ts                                :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/18 21:19:17 by dlesieur          #+#    #+#             */
/*   Updated: 2026/05/18 21:19:17 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

// Markdown parser — blockquote & callout block parsers
import type { BlockNode } from "./ast";
import { matchBracketToggle, matchCompactToggle } from "./blockLineMatchers";
import type { ParseContext } from "./parserBlockHelpers";
import { advance } from "./parserBlockHelpers";
import { subContext } from "./parserBlockContext";
import { parseInline } from "./parserInline";

export type ParseBlocksFn = (ctx: ParseContext, indent: number) => BlockNode[];

function stripOneIndent(line: string): string {
  if (line.startsWith("\t")) return line.slice(1);
  if (line.startsWith("    ")) return line.slice(4);
  if (line.startsWith("  ")) return line.slice(2);
  return line;
}

function isToggleBodyLine(line: string): boolean {
  return line.startsWith("\t") || line.startsWith("  ");
}

export function parseToggle(
  ctx: ParseContext,
  parseBlocks: ParseBlocksFn,
): BlockNode {
  const header = advance(ctx).trimStart();
  const bodyStart = ctx.pos;
  // Two openers: the explicit "> [>]" / "> [toggle]" form, and the compact
  // "#..######>" form (the editor's toggle-heading) which also carries a level.
  const compact = matchCompactToggle(header);
  const level = compact ? (compact.level as 1 | 2 | 3 | 4 | 5 | 6) : undefined;
  const summaryText = compact?.text ?? matchBracketToggle(header) ?? "";

  const bodyLines: string[] = [];
  while (ctx.pos < ctx.lines.length) {
    const line = ctx.lines[ctx.pos];
    if (line.trim() === "") {
      bodyLines.push("");
      advance(ctx);
      continue;
    }
    if (!isToggleBodyLine(line)) break;
    bodyLines.push(stripOneIndent(line));
    advance(ctx);
  }

  const innerCtx = subContext(ctx, bodyLines, bodyStart);
  return {
    type: "toggle",
    summary: parseInline(summaryText),
    children: parseBlocks(innerCtx, 0),
    ...(level ? { level } : {}),
  };
}

export function parseBlockquote(
  ctx: ParseContext,
  parseBlocks: ParseBlocksFn,
): BlockNode {
  const start = ctx.pos;
  const innerLines: string[] = [];
  while (ctx.pos < ctx.lines.length) {
    const line = ctx.lines[ctx.pos];
    const trimmed = line.trimStart();
    if (trimmed.startsWith("> ")) {
      innerLines.push(trimmed.slice(2));
      advance(ctx);
    } else if (trimmed === ">") {
      innerLines.push("");
      advance(ctx);
    } else if (trimmed === "" || !trimmed.startsWith(">")) {
      break;
    } else {
      break;
    }
  }

  const innerCtx = subContext(ctx, innerLines, start);
  return { type: "blockquote", children: parseBlocks(innerCtx, 0) };
}

export function parseCallout(
  ctx: ParseContext,
  parseBlocks: ParseBlocksFn,
): BlockNode {
  const firstLine = advance(ctx).trimStart();
  const calloutMatch = /^>\s*\[!([^\]]+?)\]\s*(.*)/.exec(firstLine);
  const kind = calloutMatch?.[1] || "note";
  const titleText = calloutMatch?.[2] || "";
  const bodyStart = ctx.pos;
  const innerLines: string[] = [];
  while (ctx.pos < ctx.lines.length) {
    const line = ctx.lines[ctx.pos].trimStart();
    if (line.startsWith("> ")) {
      innerLines.push(line.slice(2));
      advance(ctx);
    } else if (line === ">") {
      innerLines.push("");
      advance(ctx);
    } else {
      break;
    }
  }

  const innerCtx = subContext(ctx, innerLines, bodyStart);
  return {
    type: "callout",
    kind: kind.toLowerCase(),
    title: parseInline(titleText),
    children: parseBlocks(innerCtx, 0),
  };
}
