# M8: content hooks and the docs preset

Goal: math, diagrams and front matter reach the caller through hooks; the core
gains no TeX, diagram or YAML code. One call switches every docs feature on.

- `math(tex, display)`: block and inline math. Unset, throwing or non-string:
  the source is shown as before and a `render-error` diagnostic names the hook.
- `diagram(kind, source)`: asked only for `mermaid`, `graphviz`, `dot`,
  `plantuml` and `d2` fences; HTML goes in `div.md-diagram.md-diagram-<kind>`,
  null keeps the code block.
- `frontMatter(text)`: read by `renderDocument`, which now returns
  `frontMatter: { text, data }` when the document has one.
- `docsPreset(overrides)`: wrapper, anchors, heading attributes, unique ids,
  `[[toc]]`, footnote section, code frames, block attributes, tabs. Style
  fences and raw HTML stay off: they trust the document.
- Hook failures share one guard (`callSafely`) with the highlighter.

Tests: `tests/content-hooks.test.cjs`. Default output unchanged (golden).
Deferred to M9: front matter `css:` and hoisting style fences into `<head>`.
