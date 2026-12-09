# M5 — headings, table of contents, footnote section

Design: `docs/superpowers/specs/2026-12-09-docs-generator-design.md` §6. Everything is opt-in; the
default output stays byte-identical (golden test untouched).

## Surface

- `mapBlocks(blocks, fn)` — the one tree-rewriting primitive: post-order, `fn` returns the node,
  a replacement, or `null` to remove it; unchanged subtrees are shared, the input is never mutated.
- `uniqueHeadingIds()` — transform: every heading gets an id no other heading has (`intro`,
  `intro-1`, `intro-2`; a heading without one becomes `section`).
- `tableOfContents({ minLevel = 2, maxLevel = 3 })` — transform: a paragraph that is exactly
  `[[toc]]` or `[toc]` becomes a `container` of kind `toc` holding a nested list of heading links;
  removed when no heading qualifies.
- `headingAnchors: true` — render option: a permalink after the text of each heading with an id.
- `footnotes: "section"` — render option: definitions leave the flow and form one numbered
  section at the end; references become numbered links, each with a back-link.

## Tasks

1. `tests/headings-toc-footnotes.test.cjs` first (cases below), then `markdown/mapBlocks.ts`,
   `markdown/tableOfContents.ts`, `uniqueHeadingIds` in `markdown/headings.ts`.
2. `markdown/renderers/footnoteSection.ts`, the two options in `html.ts`, `footnoteRef` in `inlineHtml.ts`.
3. Styles for `.md-heading-anchor`, `.md-container-toc`, `.md-footnotes`, `.md-footnote-ref`.
4. Exports with `@example` in both index files. All gates. Commit, push, CI.

## Review focus

- 10 000 identical headings stay linear in `uniqueHeadingIds` (a counter per base id).
- A generated id never collides with a literal one written later (`a`, `a`, `a-1`).
- A footnote referenced only from another footnote is numbered and rendered; an unreferenced one
  is kept at the end; an undefined reference renders as before; a duplicate definition stays in the flow.
- Two references to one footnote get distinct ids and two back-links.
- Hostile labels, ids and heading text are escaped in every new attribute.
- Limit, stated: the table of contents is a `div` (the AST has no `nav`); `containers: { toc }` overrides it.
