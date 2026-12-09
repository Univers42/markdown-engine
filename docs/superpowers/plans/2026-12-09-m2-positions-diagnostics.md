# M2: positions and diagnostics — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every block can carry its source line, and `parseDocument` reports the problems in a document with line numbers.

**Architecture:** Line numbers are threaded through the block parser as an optional per-context line map that is absent (and costs nothing) on the default `parse()` path. Problems visible in the finished tree are found by a separate pass over it (`markdown/lint.ts`); problems only the parser can see are pushed to an optional collector that only `parseDocument` installs.

**Tech Stack:** TypeScript, `node --test`, existing gates.

**Spec:** `docs/superpowers/specs/2026-12-09-docs-generator-design.md` (§2, §5.2, §5.3)

## Global Constraints

- Gates before finishing: `make typecheck`, `make lint`, `npm test`, `npm run bench:ci`. All must pass. `coverage:parsers` cannot run on local Node 26; skip it and say so.
- `parse(markdown)` with no `positions` option: output byte-identical (golden test `tests/golden-output.test.cjs` must pass untouched) and cost within the bench bound. No re-pin of `bench/reference.json`. No edits to golden fixtures.
- No runtime dependency. No `any`, no casts to silence the checker (`scripts/check-quality-gates.cjs` enforces).
- New scanning code uses the step-counting helpers of `markdown/scanSteps.ts` where it is on the inline path; files added to the parse path are listed in `scripts/scan-census.json` if its scope pattern covers them.
- Every public export added to `index.ts` gets a doc comment with an `@example`, like its neighbours.
- Commit messages: conventional (`feat(parser): …`), no trailer of any kind. Commit on the current branch `feat/docs-generator`. Do not push.

## Review Focus

- A block inside a quote inside a list item, after front matter and after removed reference-definition lines: its `line` is the line in the original source. Test in Task 1.
- A document with 5,000 duplicate headings or 5,000 undefined footnotes: the lint pass stays linear (use `tests/support/linearity.cjs`). Test in Task 2.
- A diagnostic on the last line of a file with no trailing newline, and on line 1: `formatDiagnostics` prints the right source line. Test in Task 4.
- `formatDiagnostics` given a source containing terminal escape bytes: control characters in the quoted line are replaced, never emitted raw. Test in Task 4.
- CRLF source: lines reported by `parseDocument` match the line a text editor shows. Test in Task 3.

---

### Task 1: `positions` option

**Files:** Modify `markdown/ast.ts`, `markdown/parser.ts`, `markdown/parserBlockContext.ts` and the block parsers that build sub-contexts (quote, list, container, footnote, toggle, callout, html subset nesting). Create `tests/positions.test.cjs`.

**Produces:**
- `RichParseOptions.positions?: boolean`
- On every block node, list item, task item and table row when `positions` is true: `line: number` (1-based first source line) and `endLine: number` (last source line, inclusive, excluding trailing blank lines). Declared as optional properties on the AST types so existing code that builds nodes still typechecks.

Rules: line numbers refer to the string given to `parse` (front matter and removed reference-definition lines still count). With `positions` unset no node has either property.

- [ ] Failing tests: top-level blocks of a mixed document; front matter node is lines 1..n; blocks after front matter and after reference definitions; nested (list item → quote → code block; container → paragraph; callout; toggle; footnote definition; table rows); unclosed fence ends at the last line; `parse(source)` deep-equals the same parse with positions stripped (write a small recursive strip helper in the test) for the golden corpus `tests/fixtures/golden/corpus.md`.
- [ ] Implement.
- [ ] `npm test`, golden untouched, commit.

### Task 2: lint pass over the tree

**Files:** Create `markdown/lint.ts`, `tests/lint.test.cjs`.

**Consumes:** `Diagnostic` from `markdown/diagnostics.ts` (`{ code, severity, message, line?, hint? }`).

**Produces:** `lintBlocks(blocks: BlockNode[]): Diagnostic[]`, sorted by line. All warnings:

| code | when |
|---|---|
| `duplicate-heading-id` | a heading `id` already used earlier (reported on the later one) |
| `undefined-footnote` | a `footnote_ref` whose label has no `footnote_def` |
| `unused-footnote` | a `footnote_def` never referenced |
| `table-row-width` | a row whose cell count differs from the head's |
| `dropped-attribute` | a container whose `attributes.dropped` is non-empty (message names the reasons) |
| `empty-link` | a `link` with empty `href`, or with no visible text |
| `unsafe-url` | a `link` href or `image` src that `sanitizeUrl` (in `renderCore.ts`) rejects |

Inline problems report the `line` of the block that contains them.

- [ ] Failing tests: one positive and one negative case per code, plus the linearity test from Review Focus.
- [ ] Implement as one tree walk. Commit.

### Task 3: parser-side diagnostics and wiring into `parseDocument`

**Files:** Modify `markdown/document.ts`, `markdown/parser.ts` and the block parsers concerned; reference handling in `markdown/refDefinitions.ts` / `markdown/parserInlineMatchers.ts`; `markdown/nestingDepth.ts`. Extend `tests/parse-document.test.cjs`, `tests/fuzz-reliability.test.cjs`.

**Produces:** `parseDocument` always parses with positions and returns, sorted by line, the lint diagnostics plus these parser-side warnings:

| code | when |
|---|---|
| `unclosed-fence` | a fenced code block reaches end of input (line of the opener) |
| `unclosed-math` | a `$$` block reaches end of input |
| `unclosed-container` | a `:::` container reaches end of input |
| `unclosed-front-matter` | line 1 is `---`/`+++` with other lines after it and no closing fence, so it was read as a thematic break |
| `undefined-reference` | `[text][label]` or `[label][]` whose label has no definition |
| `nesting-capped` | the nesting-depth guard stopped parsing deeper structure |

The collector is module-level session state installed only by `parseDocument` (same pattern as `setInlineRefDefinitions` in `markdown/parser.ts`), always cleared in a `finally`. When it is absent the parser does no extra work.

Existing tests that compare `parseDocument(x).blocks` with `parse(x)` change to compare with `parse(x, { positions: true })`. The fuzz test that asserts `diagnostics` is empty changes to assert every diagnostic has a known code, a `line` ≥ 1 where present, and severity `warning`.

- [ ] Failing tests: one per code with the exact line; a clean document gives `[]`; CRLF case from Review Focus.
- [ ] Implement, gates, commit.

### Task 4: `formatDiagnostics`

**Files:** Create `markdown/formatDiagnostics.ts`, `tests/format-diagnostics.test.cjs`. Modify `index.ts`, `markdown/index.ts` (export `formatDiagnostics`, `lintBlocks`).

**Produces:** `formatDiagnostics(diagnostics: Diagnostic[], source: string, options?: { file?: string }): string`

Format, one entry per diagnostic, entries separated by a blank line, no colour:

```
docs/intro.md:12: warning duplicate-heading-id: This heading id "setup" is already used on line 4.
   12 | ## Setup
        hint: Give one of them an explicit id: ## Setup {#setup-2}
```

`file` defaults to `<input>`; without a `line` the first line is `file: severity code: message` and no source line is quoted; the `hint` line is omitted when there is none. The quoted line is cut at 160 characters and control characters are replaced with U+FFFD.

- [ ] Failing tests with exact expected strings, including Review Focus cases.
- [ ] Implement, export, gates, commit.
