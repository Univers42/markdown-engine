# M3: render overrides, transforms, error boundary — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A caller can replace how any node renders, add behaviour for `:::kind` containers and fenced languages, rewrite the tree before rendering, and get diagnostics instead of an exception when their code fails.

**Architecture:** `markdown/renderers/html.ts` keeps its switch as the default renderer. Overrides are looked up in front of it only when an override option is present, so the default path is the same code as today. `renderDocument` is the result-returning form and owns the per-block error boundary.

**Tech Stack:** TypeScript, `node --test`, existing gates.

**Spec:** `docs/superpowers/specs/2026-12-09-docs-generator-design.md` (§2, §5.5)

## Global Constraints

- Gates before finishing: `make typecheck`, `make lint`, `npm test`, `npm run bench:ci`. `coverage:parsers` cannot run on local Node 26; skip it and say so.
- `renderHtml(blocks, opts)` with none of the new options: byte-identical output (`tests/golden-output.test.cjs` untouched, fixtures never regenerated) and within the bench bound. No re-pin.
- No runtime dependency, no `any`, no silencing casts.
- A string returned by a caller's override is inserted as is (trusted). Everything the engine itself adds is escaped.
- Public exports get a doc comment with `@example`. Conventional commits, no trailers. Do not push.

## Review Focus

- An override that throws for one block in the middle of a document: the blocks before and after render normally, that block renders by default, one `render-error` carries its line. Test in Task 3.
- An override that returns a number, `null` or an object: treated as a failure (`render-error`), default rendering used. Test in Task 3.
- An override on a node type nested five levels deep (paragraph in list item in quote in container): it is called. Test in Task 1.
- `ctx.default()` called twice, or `ctx.children()` called inside `ctx.default()`'s caller: no double side effects beyond rendering twice; no infinite recursion (default never re-enters the same override for the same node). Test in Task 1.
- A transform that returns something that is not an array, or throws: reported as `render-error`, the untransformed blocks are rendered. Test in Task 2.

---

### Task 1: `render`, `containers`, `codeBlocks`

**Files:** Modify `markdown/renderers/html.ts`, `markdown/renderers/inlineHtml.ts`. Create `markdown/renderers/renderContext.ts`, `tests/render-overrides.test.cjs`.

**Produces (on `HtmlRenderOptions`):**

```ts
type NodeOfType<T extends string> = Extract<BlockNode | InlineNode, { type: T }>;

export interface RenderContext {
  /** The node's default HTML (nested nodes still go through overrides). */
  default(): string;
  /** The node's children rendered; "" for a node without children. */
  children(): string;
  renderBlocks(blocks: BlockNode[]): string;
  renderInlines(nodes: InlineNode[]): string;
  escape(text: string): string;
  /** 1-based source line when the tree was parsed with positions. */
  line: number | undefined;
  classPrefix: string;
  /** Adds a diagnostic to renderDocument's result; a no-op under renderHtml. */
  report(diagnostic: Diagnostic): void;
}

export type RenderOverride<N> = (node: N, ctx: RenderContext) => string | undefined;

render?: { [T in (BlockNode | InlineNode)["type"]]?: RenderOverride<NodeOfType<T>> };
/** Keyed by container kind (`:::kind`), matched exactly. */
containers?: Record<string, RenderOverride<NodeOfType<"container">>>;
/** Keyed by fence language, matched case-insensitively. */
codeBlocks?: Record<string, RenderOverride<NodeOfType<"code_block">>>;
```

Lookup order for a node: `containers[kind]` or `codeBlocks[lang]`, then `render[type]`, then the default. Returning `undefined` falls through to the next. Keys are looked up as own properties only (`Object.hasOwn`), so `:::constructor` finds nothing.

`list_item` and `task_item` are overridable through `render`; table rows and cells are not (the table is).

- [ ] Failing tests: override heading and paragraph; `undefined` falls through; inline `link`, `code`, `image`, `text` overrides; `ctx.children()`/`ctx.default()`; container by kind with `node.params` and `node.attributes`; code block by language in any case; lookup order; own-property rule; Review Focus cases 3 and 4; `renderHtml` without overrides equals before (golden).
- [ ] Implement. Commit.

### Task 2: `transform` and `collectHeadings`

**Files:** Create `markdown/headings.ts`, `tests/transform.test.cjs`. Modify `markdown/renderers/html.ts`.

**Produces:**
- `transform?: Array<(blocks: BlockNode[]) => BlockNode[]>` on `HtmlRenderOptions`, applied in order before rendering.
- `collectHeadings(blocks: BlockNode[]): HeadingEntry[]` with `interface HeadingEntry { level: 1|2|3|4|5|6; id: string | undefined; text: string; line: number | undefined }`, in document order, including headings nested in quotes, lists, containers, callouts and toggles; `text` is the plain text of the heading's inline children.

- [ ] Failing tests: a transform that drops a block, one that appends, two in order; headings of a nested document; plain text of a heading with bold, code, link and emoji.
- [ ] Implement. Commit.

### Task 3: `renderDocument` and the error boundary

**Files:** Create `markdown/renderers/renderDocument.ts` (or extend `html.ts` if that is simpler), `tests/render-document.test.cjs`. Modify `index.ts`, `markdown/index.ts`, `tests/fuzz-reliability.test.cjs`.

**Produces:**
- `renderDocument(blocks: BlockNode[], options?: HtmlRenderOptions): RenderedDocument` with `interface RenderedDocument { html: string; diagnostics: Diagnostic[]; headings: HeadingEntry[] }`. `headings` is collected after transforms.
- Error boundary: each top-level block is rendered in a `try`. On a throw, or an override returning a non-string non-undefined value, a `render-error` (severity `error`, the block's `line`, message naming the node type and the error text) is recorded and the block is rendered again with all overrides disabled. If that also throws, the block becomes `<pre>` holding its escaped plain text.
- A failing transform is recorded as `render-error` and skipped.
- `renderHtml` uses the same boundary whenever any of `render`, `containers`, `codeBlocks`, `transform` is set (diagnostics discarded); with none set it runs exactly as today, with no `try` per block.
- `renderDocument` cannot throw for any `blocks` value: a non-array is an empty document plus one `render-error`.
- Exports: `renderDocument`, `collectHeadings`, types `RenderedDocument`, `HeadingEntry`, `RenderContext`, `RenderOverride`.

- [ ] Failing tests for each sentence above and Review Focus cases 1, 2, 5.
- [ ] Fuzz: 200 fuzzed documents through `renderDocument` with overrides that randomly return a string, `undefined`, a number, or throw: never throws, `html` is a string.
- [ ] Implement, export, all gates, commit.
