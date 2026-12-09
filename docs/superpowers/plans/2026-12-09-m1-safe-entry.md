# M1: golden output, safe entry point, math fix — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Freeze today's output behind a golden test, then add an entry point that accepts any input, never throws and returns diagnostics, and stop `$$…$$` content from being lost.

**Architecture:** New small files beside the parser (`markdown/input.ts`, `markdown/diagnostics.ts`, `markdown/document.ts`); `parse()` only gains type coercion. The math fix is local to the `$$` branch of the block parser plus one inline matcher.

**Tech Stack:** TypeScript, `node --test` (`tests/*.test.cjs` via `tests/support/loadMarkengine.cjs`), existing gates.

**Spec:** `docs/superpowers/specs/2026-12-09-docs-generator-design.md` (§2, §5.1, §5.4, §5.7)

## Global Constraints

- Gates before push: `make typecheck`, `make lint`, `npm run test:unit`, `npm run bench:ci`. `coverage:parsers` cannot run on local Node 26; it is verified by CI on the pushed branch.
- `parse(markdown)` and `renderHtml(blocks, opts)` output byte-identical for string input, except the math cases in Task 4.
- No runtime dependency. No re-pin of `bench/reference.json`.
- New files on the parse path are added to `scripts/scan-census.json` scope.
- Branch `feat/docs-generator`. Commit messages carry no trailer.

## Review Focus

- A string with CRLF passed to `parse()`: output must equal today's (no normalising in `parse`). Test in Task 2.
- An object whose `toString` throws passed to `parseDocument`: no throw, empty document plus `internal-error`. Test in Task 3.
- `$$` opener with text on the same line and a later closing `$$`: the opener's text is kept as the first line. Test in Task 4.
- A lone unclosed `$$x` line at end of input: content kept, no throw. Test in Task 4.
- `$$$$` and `$$ $$`: no throw, nothing dropped silently other than an empty formula. Test in Task 4.

---

### Task 1: Golden-output test

**Files:** Create `tests/golden-output.test.cjs`, `tests/fixtures/golden/corpus.md`, `tests/fixtures/golden/*.html|json` (generated).

- [ ] Corpus: `testing_markdown.md` plus a block of edge cases (unclosed fence, nested lists, tables, callouts, containers, footnotes, html, front matter). No `$$` on a line with other text (Task 4 changes that on purpose).
- [ ] Test `golden: parse + renderHtml match the pinned output` for three configurations: defaults; `{ htmlSubset: true }` parse; `renderHtml` with `{ wrapperClass: "markdown-body", sanitizeHtml: true }`. Compares AST JSON and HTML with `assert.strictEqual`. `UPDATE_GOLDEN=1` rewrites the fixtures.
- [ ] Generate fixtures at the unmodified commit, run, commit.

### Task 2: Input coercion and normalising

**Files:** Create `markdown/input.ts`, `tests/input-normalise.test.cjs`. Modify `markdown/parser.ts` (`parse`).

**Produces:**
- `coerceMarkdownInput(input: unknown): string` — `null`/`undefined` → `""`, string unchanged, otherwise `String(input)`.
- `normalizeMarkdownInput(input: unknown): string` — coerce, strip one leading U+FEFF, `\r\n` and lone `\r` → `\n`, U+0000 → U+FFFD.

- [ ] Failing tests: `parse(undefined)`, `parse(null)`, `parse(42)` return arrays (`42` → one paragraph "42"); `parse("# a\r\n")` deep-equals what it returns today (pin the value in the test); normalise cases above.
- [ ] Implement; `parse` calls `coerceMarkdownInput` first.
- [ ] Tests, golden, commit.

### Task 3: `parseDocument` and diagnostics

**Files:** Create `markdown/diagnostics.ts`, `markdown/document.ts`, `tests/parse-document.test.cjs`. Modify `markdown/parser.ts` (rename private `parseDocument` → `parseBlocksOfSource`, export what `document.ts` needs), `markdown/index.ts`, `index.ts`, `tests/fuzz-reliability.test.cjs`, `scripts/scan-census.json`.

**Produces:**
- `interface Diagnostic { code: string; severity: "warning" | "error"; message: string; line?: number; hint?: string }`
- `interface ParsedDocument { blocks: BlockNode[]; diagnostics: Diagnostic[] }`
- `parseDocument(input: unknown, options?: RichParseOptions): ParsedDocument`

Behaviour: normalise input; with `htmlSubset` and input over the 200 KB limit, emit `input-too-large` (warning) and parse without the subset; any thrown error becomes `internal-error` (error) and `blocks` is one paragraph holding the normalised source as a single text node (empty array for empty source). A throw inside normalising itself yields `[]` plus `internal-error`.

- [ ] Failing tests for each sentence above, plus: string input gives the same blocks as `parse()` when no normalising applies; CRLF input gives the same blocks as the LF version.
- [ ] Implement, export from both index files.
- [ ] Fuzz: extend the existing seeded loop to call `parseDocument` with soup and with non-string values; assert no throw and `Array.isArray(blocks)`.
- [ ] Gates, commit.

### Task 4: Math content is never lost

**Files:** Modify `markdown/parser.ts` (`$$` branch), `markdown/parserBlockParsers.ts` (`parseMathBlock`), `markdown/parserInlineMatchers.ts` (new `$$…$$` inline matcher), `scripts/scan-census.json`. Create `tests/math-content.test.cjs`.

Rules:
1. Line is `$$` alone: unchanged.
2. Line is `$$body$$` and nothing else: `math_block` with `value: body` (today: empty value).
3. Line starts with `$$`, has no closing `$$` on it: block opener; the text after `$$` becomes the first line of the value (today: dropped).
4. Line starts with `$$body$$` followed by other text: not a block; the paragraph parser takes it, and the inline matcher turns `$$body$$` into `math_inline` with `value: body`.

- [ ] Failing tests: `$$x^2$$` → block `x^2`; `$$x^2$$ and $a$` → paragraph [math_inline `x^2`, text ` and `, math_inline `a`]; `$$ a = b\nc\n$$` → block `a = b\nc`; `$$x` at end of input → block `x`; `$$$$` and `$$ $$` do not throw; rendered HTML of case 4 contains `x^2`.
- [ ] Implement with step-counted scans only; update census counts and reasons.
- [ ] Golden unchanged (corpus avoids these forms); linear-time tests pass; commit.

### Task 5: Gate run and CI

- [ ] `make typecheck && make lint && npm run test:unit && npm run bench:ci` locally.
- [ ] Push `feat/docs-generator`, watch CI (covers `coverage:parsers` on Node 22), fix until green.

## Deferred from the spec's M1 line (stated, not hidden)

Widening the coverage gate to `markdown/` and the scan census to the block
parsers and renderers. `c8` measures `dist/`, while `markdown/` tests run from
esbuild bundles, so this needs source-map plumbing; and a census of the block
parsers means classifying every existing loop. Both are their own milestone
(M1b) so M1 stays reviewable.
