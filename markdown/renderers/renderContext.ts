// Render overrides — the caller's own rendering for a node type, a `:::kind`
// container or a fenced language, looked up in front of the default renderer.
//
// A string an override returns is inserted as is: the caller owns it. An
// override that returns `undefined` passes; anything else that is not a string
// is a failure, thrown here and caught by the error boundary of the renderer.
//
// Caveat: `ctx.line` of an inline node is the line of the last block entered
// that carries one, so a link in a table cell reports the table's first line.

import type { BlockNode, InlineNode, TaskItemNode } from "../ast";
import type { Diagnostic } from "../diagnostics";

export type RenderableNode = BlockNode | InlineNode | TaskItemNode;

type NodeByType = { [T in RenderableNode["type"]]: Extract<RenderableNode, { type: T }> };
type ContainerNode = NodeByType["container"];
type CodeBlockNode = NodeByType["code_block"];

export interface RenderContext {
  /** The node's default HTML. Nested nodes still go through overrides. */
  default(): string;
  /** The node's children rendered; "" for a node without children. */
  children(): string;
  renderBlocks(blocks: BlockNode[]): string;
  renderInlines(nodes: InlineNode[]): string;
  escape(text: string): string;
  /** 1-based source line, when the tree was parsed with positions. */
  line: number | undefined;
  classPrefix: string;
  /** Adds a diagnostic to renderDocument's result; does nothing under renderHtml. */
  report(diagnostic: Diagnostic): void;
}

export type RenderOverride<N> = (node: N, ctx: RenderContext) => string | undefined;

export type RenderOverrides = { [T in keyof NodeByType]?: RenderOverride<NodeByType[T]> };

export interface RenderOverrideOptions {
  /** Replaces how a node type renders. Return `undefined` to keep the default. */
  render?: RenderOverrides;
  /** Keyed by container kind (`:::kind`), matched exactly. Tried before `render.container`. */
  containers?: Record<string, RenderOverride<ContainerNode>>;
  /** Keyed by fence language, any case. Tried before `render.code_block`. */
  codeBlocks?: Record<string, RenderOverride<CodeBlockNode>>;
}

/** What the renderer lends an override: everything of RenderContext it cannot build itself. */
export type RenderParts = Pick<
  RenderContext,
  "default" | "children" | "renderBlocks" | "renderInlines" | "escape" | "classPrefix"
>;

export interface RenderHooks {
  render: RenderOverrides;
  containers: Map<string, RenderOverride<ContainerNode>>;
  codeBlocks: Map<string, RenderOverride<CodeBlockNode>>;
  /** Null under renderHtml: reports are dropped. */
  diagnostics: Diagnostic[] | null;
  /** Line of the last block entered that carries one. */
  line: number | undefined;
  /** Set while the error boundary renders a failed block again by default. */
  disabled: boolean;
}

export function hasRenderOverrides(options: RenderOverrideOptions | undefined): boolean {
  return options?.render != null || options?.containers != null || options?.codeBlocks != null;
}

export function createRenderHooks(
  options: RenderOverrideOptions,
  diagnostics: Diagnostic[] | null,
): RenderHooks {
  return {
    render: isRecord(options.render) ? options.render : {},
    containers: ownFunctions(options.containers, (kind) => kind),
    codeBlocks: ownFunctions(options.codeBlocks, (lang) => lang.toLowerCase()),
    diagnostics,
    line: undefined,
    disabled: false,
  };
}

function isRecord(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

// Own keys only, into a Map: `:::constructor` finds nothing inherited.
function ownFunctions<F>(
  record: Record<string, F> | undefined,
  key: (name: string) => string,
): Map<string, F> {
  const out = new Map<string, F>();
  if (!isRecord(record)) return out;
  for (const name of Object.keys(record)) {
    const handler = record[name];
    if (typeof handler === "function") out.set(key(name), handler);
  }
  return out;
}

/** The caller's HTML for `node`, or undefined when no override takes it. */
export function applyOverride(hooks: RenderHooks, node: RenderableNode, parts: RenderParts): string | undefined {
  if (hooks.disabled) return undefined;
  if ("line" in node && node.line !== undefined) hooks.line = node.line;
  const specific = specificOverride(hooks, node, parts);
  if (specific !== undefined) return specific;
  if (!Object.hasOwn(hooks.render, node.type)) return undefined;
  return callTyped(hooks.render, node.type, node, hooks, parts);
}

function specificOverride(hooks: RenderHooks, node: RenderableNode, parts: RenderParts): string | undefined {
  if (node.type === "container") {
    const handler = hooks.containers.get(node.kind);
    return handler ? checked(node.type, handler(node, contextOf(hooks, parts))) : undefined;
  }
  if (node.type === "code_block") {
    const handler = hooks.codeBlocks.get(node.lang.toLowerCase());
    return handler ? checked(node.type, handler(node, contextOf(hooks, parts))) : undefined;
  }
  return undefined;
}

function callTyped<T extends keyof NodeByType>(
  overrides: RenderOverrides,
  type: T,
  node: NodeByType[T],
  hooks: RenderHooks,
  parts: RenderParts,
): string | undefined {
  const handler = overrides[type];
  if (typeof handler !== "function") return undefined;
  return checked(type, handler(node, contextOf(hooks, parts)));
}

function contextOf(hooks: RenderHooks, parts: RenderParts): RenderContext {
  return {
    ...parts,
    line: hooks.line,
    report: (diagnostic) => {
      hooks.diagnostics?.push(diagnostic);
    },
  };
}

function checked(type: string, out: unknown): string | undefined {
  if (out === undefined || typeof out === "string") return out;
  const got = out === null ? "null" : typeof out;
  throw new TypeError(`the override for "${type}" returned ${got}, not a string`);
}
