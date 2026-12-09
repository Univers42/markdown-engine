# M11 — Link and anchor checking, diagnostics report, `--strict`, `check`

## Done when

- After every page is rendered, each `href`/`src` in each article is checked:
  a `.md`/`.omd`/`.markdown` link must name a page (and is rewritten to its
  URL), a relative link to another file of the docs folder is copied into the
  site and rewritten, a site path must be a page, a static file or an asset,
  and a `#anchor` must be an `id` on its target page.
- A broken link is a `broken-link` error with the page's file and the line
  where the target is written.
- `markengine build --strict` and `markengine check` (no output written) exit
  1 on any error; warnings never fail. Every run ends with a count line.
- Bug fix in the shared `normalizeInlineLinkHref`: `[a](intro.md)` was turned
  into `https://intro.md` (`.md` is a real top-level domain). A target that is
  a single Markdown file name now stays relative. Regression test in
  `tests/site-links.test.cjs`.

## Calls

- The line of a broken link is the first place its target is written in the
  source; two identical broken targets report the first line.
