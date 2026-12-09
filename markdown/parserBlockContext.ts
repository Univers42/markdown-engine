/* ************************************************************************** */
/*                                                                            */
/*                                                        :::      ::::::::   */
/*   parserBlockContext.ts                              :+:      :+:    :+:   */
/*                                                    +:+ +:+         +:+     */
/*   By: dlesieur <dlesieur@student.42.fr>          +#+  +:+       +#+        */
/*                                                +#+#+#+#+#+   +#+           */
/*   Created: 2026/05/18 21:19:17 by dlesieur          #+#    #+#             */
/*   Updated: 2026/05/18 21:19:17 by dlesieur         ###   ########.fr       */
/*                                                                            */
/* ************************************************************************** */

// Markdown parser — parse context and cursor utilities
import type { BlockNode, SourceLines } from './ast';

export interface ParseContext {
  lines: string[];
  pos: number;
  /** Only with `positions`: the 1-based source line of each entry of `lines`. */
  lineMap?: number[];
}

/**
 * A context over `lines`, the stripped copies of the parent's lines from
 * `from` on, one for one. Carries the line map only when the parent has one.
 */
export function subContext(ctx: ParseContext, lines: string[], from: number): ParseContext {
  if (!ctx.lineMap) return { lines, pos: 0 };
  return { lines, pos: 0, lineMap: ctx.lineMap.slice(from, from + lines.length) };
}

/** With a line map, gives `node` the source lines of `ctx.lines[from..end)`, trailing blanks excluded. */
export function stampLines(ctx: ParseContext, node: SourceLines, from: number, end: number): void {
  const map = ctx.lineMap;
  if (!map) return;
  let last = end - 1;
  while (last > from && ctx.lines[last].trim() === '') last--;
  node.line = map[from];
  node.endLine = map[last];
}

export function peek(ctx: ParseContext): string | null {
  return ctx.pos < ctx.lines.length ? ctx.lines[ctx.pos] : null;
}

export function advance(ctx: ParseContext): string {
  return ctx.lines[ctx.pos++];
}

/** Consumes every line left and keeps them as one paragraph of source text. */
export function restAsSourceText(ctx: ParseContext): BlockNode[] {
  const value = ctx.lines.slice(ctx.pos).join('\n');
  ctx.pos = ctx.lines.length;
  return value ? [{ type: 'paragraph', children: [{ type: 'text', value }] }] : [];
}
