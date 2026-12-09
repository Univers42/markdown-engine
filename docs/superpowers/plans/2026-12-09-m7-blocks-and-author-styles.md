# M7: content blocks and author styles

Goal: a page written only in `.omd` looks finished, and its author can restyle any part of it.

1. `styles/markengine.css` and the themes sit in `@layer markengine.theme, markengine.base`:
   unlayered author CSS always wins.
2. Content blocks styled by the engine: split `:::hero`, `:::stats`/`:::stat`, `:::timeline`,
   `:::quote`, `:::compare`, `:::grid {.numbered}`, `md-numbered` sections and contents.
3. Render options, all default off (default output unchanged):
   - `blockAttributes`: `.class`, `#id`, `--property=value` from a container's trailing `{…}`;
     anything else stays in `data-params`.
   - `styleBlocks`: a ```` ```css style ```` fence becomes `<style>`; `<` is written `\3c `.
   - `trustedHtml`: raw HTML blocks written as they are; `sanitizeHtml` still wins.
4. Tests: `tests/block-attributes.test.cjs` (8, incl. fuzz); `tests/styles.test.cjs` reads layers.
5. Showcase: the Napoleon page drops its block CSS; its own touches move into a style fence.

Deferred: `{.class}` on headings; front-matter `css:`; hoisting style fences to `<head>` (M9).
