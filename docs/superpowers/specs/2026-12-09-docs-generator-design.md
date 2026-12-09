# MarkEngine → documentation generator: design and roadmap

Date: 2026-12-09. Status: awaiting approval. Nothing here is built yet.

## 1. Intent

Turn MarkEngine from a fast markdown-to-HTML library into something a team can
point at a folder of markdown and get a complete documentation site, the way
they would with Docusaurus, while keeping what already makes it good: a
dependency-free core, linear-time parsing, and strict CI.

Why: the engine already parses 2 MB (8,100 blocks) in 52 ms and renders it in
27 ms (measured 2026-12-09, Node 26, `scratchpad/try.mjs`). Docusaurus compiles
every page through MDX and a bundler. Build speed, page weight and precise
error reports are where this project can be better, not merely equal.

## 2. Builder contract (the standing brief for every milestone)

Read this before each milestone. It is the prompt the builder works under.

1. **CI is green at every commit that reaches a branch.** Before pushing, run
   exactly what `.github/workflows/ci.yml` runs: `make typecheck`, `make lint`,
   `npm run coverage:parsers`, `npm run bench:ci`. A red gate is fixed, never
   skipped or suppressed. New gates added by this roadmap join that list.
   Baseline on 2026-12-09 at commit `4b9d703`: typecheck, lint and
   `bench:ci` pass, `npm run test:unit` passes 518 of 518. On Node 26
   `coverage:parsers` cannot start (`c8`'s `yargs` fails to load), so that
   gate must be run under Node 22, the version CI uses
   (`npx -y node@22 node_modules/.bin/c8 …` or a Node 22 install).
2. **Additive by default.** `parse(markdown)` and `renderHtml(blocks, opts)`
   keep their signatures, and with no new option set their output stays
   byte-identical. A golden-output test (M1) proves it from then on. The two
   deliberate exceptions are bug fixes listed in §5 (non-string input, lost
   math content); each lands with a regression test.
3. **Linear time stays linear.** Every new scanner goes through the existing
   step-counting helpers (`markdown/scanSteps.ts`) and the scan census
   (`scripts/check-scan-census.cjs`). No new regex with nested quantifiers.
4. **The core has zero runtime dependencies.** Anything that needs a package
   (highlighter, math, YAML) lives in `site/` and is reached through a hook the
   core defines. The core must work with every hook unset.
5. **Nothing is trusted.** All new output is escaped with the existing
   `escapeHtml`/`sanitizeUrl`. Raw HTML stays behind the existing allowlist.
   Output from a user-supplied render function is the one trusted string, and
   the docs say so.
6. **Never throw at the user, never lose their content.** A failure becomes a
   diagnostic plus the best fallback (default rendering, then escaped source).
7. **Test first.** Each behaviour lands with a failing test written before it,
   in the existing `node --test` suite (`tests/*.test.cjs`, loaded through
   `tests/support/loadMarkengine.cjs`).
8. **Measured, not claimed.** Any speed or size statement cites a bench script
   in `bench/` that someone else can rerun.
9. **One milestone = one branch `feat/<name>` = one pull request.** Pushing and
   merging need the owner's go-ahead each time.
10. **Build only the milestone.** Extra ideas go to §9, not into the diff.

## 3. Goals, non-goals, anti-goals

Goals
- An engine that reports every problem with a line number and still renders.
- Any element's output and any style changeable without forking.
- The content features a docs site needs (§6).
- A site generator with Docusaurus's everyday feature set (§7), faster builds,
  and pages that read with JavaScript turned off.
- Docusaurus-compatible front matter and admonition syntax, so an existing
  docs folder builds with little or no editing.

Non-goals for this roadmap (candidates for later, §9)
- React/MDX components inside markdown.
- Versioned docs, translations, a blog.
- A third-party plugin marketplace.
- User-defined inline syntax (see §5.5 for why and for the substitute).

Anti-goals (a failure even if it "works")
- A core that needs `npm install` of anything to render.
- A build that passes while a page has a broken link or a dropped block.
- A page that is blank until JavaScript runs.
- Any speed claim against Docusaurus without a rerunnable benchmark.

## 4. Approaches considered

- **A. Layered, in this repo (chosen).** Core engine stays as is and gains
  hooks; `extensions/` holds built-in content features written on those hooks;
  `site/` is the generator and the only place with dependencies. Keeps the
  speed, keeps the library usable alone, one CI.
- **B. Plug the engine into VitePress/Astro.** Fastest route to a full site,
  but build speed, error behaviour and client weight become theirs.
- **C. Everything inside the core.** Least structure up front; every consumer
  (including the osionos editor) then carries site code and dependencies.

The owner picked A, built in the order engine → content → site.

All work targets the `markdown/` pipeline, which
`docs/canonical-api-migration.md` already names as canonical. `src/` is not
extended; its `ParseDiagnostic` shape (`code`, `message`, `severity`, `span`)
is reused so the two can merge later.

## 5. Phase 1: a sturdy, open engine

5.1 **Safe entry point.** `parseDocument(input, options) → { blocks,
diagnostics }`. Accepts anything: non-strings are coerced (`null`/`undefined`
→ empty, others via `String`), a BOM is stripped, CRLF and lone CR become LF,
NUL becomes U+FFFD. It cannot throw: an internal error is caught, reported as
`internal-error`, and the affected source is kept as an escaped paragraph.
`parse()` gets only the type coercion (today `parse(undefined)` throws a
`TypeError`); it does not normalise line endings, so its output for existing
documents, CRLF ones included, does not change. (`parseDocument` is today the
name of a private function in `markdown/parser.ts`; that one is renamed.) An oversize `htmlSubset` input, which today silently returns an
empty document, reports `input-too-large` and falls back to parsing without
the HTML subset.

5.2 **Positions.** Option `positions: true` adds `line` (1-based start) and
`endLine` to every block node. Off by default so the default tree stays
byte-identical. Diagnostics always carry lines.
The parser drops line numbers in three places today (front matter is sliced
off, reference-definition lines are removed, containers and quotes re-parse
stripped line arrays), so M2 threads a line map through those. Positions are
lines, not byte offsets: inline problems (`undefined-reference`, `empty-link`,
`unsafe-url`) report the line of the block that contains them. Full spans, as
`docs/canonical-api-migration.md` plans, stay a later step; the diagnostic
type keeps `code`/`message`/`severity` from `src/types.ts` so it can gain a
`span` then without a rename.

5.3 **Diagnostics.** Warnings unless noted: `unclosed-fence`,
`unclosed-container`, `unclosed-front-matter`, `table-row-width`,
`dropped-attribute` (already tracked in `ContainerAttributes.dropped`),
`duplicate-heading-id`, `undefined-footnote`, `unused-footnote`,
`undefined-reference`, `empty-link`, `unsafe-url`, `nesting-capped`,
`input-too-large`, `render-error` (error), `internal-error` (error). Each has a
stable code, a one-line message, a line, and where useful a `hint`.
`formatDiagnostics(diagnostics, source)` prints `file:line` with the offending
line, for terminals and CI logs.

5.4 **Lost math fix.** `$$x^2$$ and $a$` renders an empty math box today. A
one-line `$$…$$` followed by more text becomes inline math inside a paragraph;
`$$…$$` alone on its line stays a block. Regression test included.

5.5 **Changing the output.** New `renderHtml` options:
- `render: { heading(node, ctx), code_block(node, ctx), link(node, ctx), … }`
  keyed by node type, blocks and inlines alike. Return a string to replace the
  output, or `undefined` to keep the default. `ctx` offers `children()`,
  `default()`, `escape()`, `attrs()`, the node's `line`, and `report()` to add
  a diagnostic.
- `containers: { tabs(node, ctx) }` and `codeBlocks: { mermaid(node, ctx) }`,
  keyed by `:::kind` and by fence language. These are the extension points for
  new block syntax: the parser already turns any `:::kind params {k=v}` into a
  generic `container` node and any fence into a `code_block`, so new features
  need no parser change and cannot break linear time.
- `transform: [(blocks, ctx) => blocks]` runs on the tree before rendering
  (collect headings, rewrite links, inject a table of contents).
- Each top-level block renders inside an error boundary: a throwing override
  yields `render-error` and the default rendering.
- `renderDocument(blocks, opts) → { html, diagnostics, headings }` is the
  result-returning form; `renderHtml` keeps returning a string.

User-defined inline syntax is left out on purpose: a caller-supplied tokenizer
inside the inline scanner cannot be held to the linear-time guarantee. The
substitute is `render` overrides on existing inline nodes, including
`variable` (`{{name}}`).

5.6 **Changing the look.** `classes: { heading: "…", table: "…" }` per node
type on top of the existing `classPrefix`; `attributes(node) → record` to add
attributes; `blockState: false` to drop the `data-block-state` attributes that
only the editor needs. A stylesheet `styles/markengine.css` ships with the
repo, written entirely on `--md-*` custom properties, plus three themes
(light, dark, high-contrast) that are nothing more than variable sets. A new
look is a new set of variables; nothing is hard-coded.

5.7 **Fuzz gate.** `tests/fuzz-reliability.test.cjs` already fuzzes the
parser with a seed; it is extended to feed mutated and random input to
`parseDocument` + `renderDocument` and assert: no throw, output is a
string, time stays within the linear bound already used by the ratio tests.
It joins CI.

## 6. Phase 2: documentation-grade content

Every item is a module in `extensions/` built only on the §5.5 hooks, each
independently switchable, all on in the `docs` preset.

- Headings: unique ids (suffix on collision), permalink anchors,
  `collectHeadings()`, `[[toc]]` / `[toc]` replaced by a table of contents.
- Code blocks: the info string is parsed (`title="a.ts"`, `{1,3-5}`,
  `showLineNumbers`, `diff`); output has a title bar, per-line spans,
  highlighted lines, a copy button. Highlighting goes through a
  `highlight(code, lang) → html` hook; unset means escaped plain code.
- Admonitions: `:::note|tip|info|warning|danger Title` and GitHub
  `> [!NOTE]` both render with a visible title and icon. The GitHub form
  already shows its title; the `:::` form today only puts it in a
  `data-params` attribute. Docusaurus 3's `:::note[Title]` is accepted too.
- Tabs (a `tabs` container holding `tab Label` containers, both written with
  the existing `:::` syntax; no new `::` marker), code groups, steps, cards, badges,
  collapsible details. Tabs work without JavaScript (radio inputs).
- Footnotes gathered into one end section with back-links.
- Images: lazy loading, captions from the title, width/height when known.
- Links: external links marked and given `rel="noopener"`, heading links
  checked against known ids when the caller supplies them.
- Math and diagrams: `math(tex, display) → html` and
  `diagram(kind, source) → html` hooks. Unset, the source is shown in a
  labelled code box, never dropped.
- Front matter: handed to the caller as raw text plus an optional
  `frontMatter(text) → data` hook (the core gains no YAML parser).

## 7. Phase 3: the site generator (`site/`)

Command: `markengine build | dev | check`, with zero configuration needed for
a `docs/` folder and an optional `markengine.config.mjs`.

- **Pages.** File path becomes URL, `index.md`/`README.md` are folder indexes,
  clean URLs, `slug` override.
- **Docusaurus compatibility.** Reads `title`, `description`, `slug`,
  `sidebar_label`, `sidebar_position`, `hide_title`, `draft`, `tags` and
  `_category_.json`.
- **Layout.** Top bar, collapsible sidebar built from the folder tree, page
  table of contents with scroll highlight, breadcrumbs, previous/next,
  "edit this page", last-updated date from git, light/dark/custom themes,
  mobile menu, skip link and landmarks, print styles.
- **Templates.** Plain functions `(page, site) → string`, each replaceable
  from the config. No template language.
- **Checks.** Every internal link and `#anchor` is verified; all engine
  diagnostics are printed as `file:line`. `--strict` (and `check`) exit
  non-zero on any error or broken link.
- **Search.** Index built at build time, split per section, fetched on first
  use by a small script. No service, no dependency.
- **Speed.** Pages built in parallel on worker threads; a content-hash cache
  in `.markengine/` rebuilds only changed pages and pages whose navigation
  changed. `dev` watches files and live-reloads over server-sent events.
- **Output.** Hashed CSS/JS, copied static assets, `sitemap.xml`,
  `robots.txt`, `404.html`, canonical and Open Graph tags.
- **JavaScript budget.** Every page reads fully with JavaScript off. Theme
  switch, search, copy buttons and the mobile menu share one script of at
  most 10 KB gzipped, enforced by a CI size check.
- **Packaging.** `site/` has its own `package.json` with its own
  dependencies and is bundled by `esbuild` (already a dev dependency) into one
  JavaScript file exposed as the `markengine` command, so it runs on plain
  Node 22. The root package gains no runtime dependency. The repo-wide gates
  (`madge`, unused exports, typecheck) are extended to cover `site/`.
- **Unsupported Docusaurus content.** `import`/`export` lines and JSX tags
  are shown as escaped text and reported as `unsupported-mdx` warnings. The
  compatibility target is the docs folder that `create-docusaurus` generates
  for its classic template: it must build with no errors.
- **Dependencies (site only).** `yaml` for front matter, `shiki` for
  highlighting, `katex` for math. Mermaid is loaded in the browser, and only
  on pages that contain a diagram.
- **Proof.** `bench/site-vs-docusaurus/` builds the same generated 1,000-page
  corpus with both tools and records cold build, one-file rebuild, HTML and
  JavaScript bytes per page. The README quotes only those numbers.
- **Dogfood.** A new user guide in `docs/guide/` (the internal specs and
  notes in `docs/` are not published) becomes a site built by `markengine build
  --strict` in CI and published to GitHub Pages. The `Univers42/playground`
  site then switches from its hand-written `scripts/build.mjs` to it, in a pull
  request on that repo that moves the commit pinned in its workflow. Pages
  needs its own workflow with deploy permission; `ci.yml` stays read-only.

## 8. Roadmap

Each line is one branch and one pull request that must be green before the
next starts. Each gets its own task-level plan when it begins.

Phase 1
- M1 Golden-output test of today's behaviour; `parseDocument`, input
  normalising, `parse()` coercion, math fix.
- M2 `positions`, the diagnostic set, `formatDiagnostics`.
- M3 `render` / `containers` / `codeBlocks` / `transform`, error boundary,
  `renderDocument`.
- M4 `classes`, `attributes`, `blockState`, stylesheet and themes, fuzz gate.

Phase 2
- M5 Headings, table of contents, footnote section.
- M6 Code-block info string, line features, `highlight` hook.
- M7 Admonitions, tabs, code groups, steps, cards, details, images, links.
- M8 `math`, `diagram`, `frontMatter` hooks; the `docs` preset.

Phase 3
- M9 `site/` core: config, routing, base layout, `build`.
- M10 Sidebar, page contents, breadcrumbs, previous/next, Docusaurus fields.
- M11 Link and anchor checking, diagnostics report, `--strict`, `check`.
- M12 Search.
- M13 Cache, worker threads, `dev` with live reload.
- M14 Themes, accessibility pass, SEO files, JavaScript size gate.
- M15 Dogfood docs on Pages, benchmark against Docusaurus.
- M16 Move the playground site onto the generator.

New CI gates arrive with the milestone that makes them possible: golden
output (M1), fuzz (M4), docs site `--strict` build (M11), script size (M14).

## 9. Later candidates (not in this roadmap)

Versioned docs, translations, blog, MDX-style components, build-time Mermaid,
PDF export of a whole site, a plugin registry.

## 10. Calls made by the designer, open to correction

- Extension happens on the tree and at render time, not inside the parser.
- `shiki`, `katex`, `yaml` as the site's dependencies. If the M15 benchmark
  shows highlighting dominating build time, `shiki` is swapped behind the
  `highlight` hook.
- Search is home-built and aimed at sites up to a few thousand pages.
- Mermaid is the single feature that needs browser JavaScript.
- The speed gate is never re-pinned to absorb this work. `parse()` and
  `renderHtml()` must stay within the existing 10% bound, so diagnostics are
  collected only when `parseDocument` passes a collector, and the per-block
  error boundary exists only in `renderDocument`.
- M1 also widens the gates to the code this roadmap touches: a coverage
  threshold for `markdown/` and, later, `extensions/` and `site/` (today only
  the legacy `src/` parsers are measured), and the scan census extended to the
  block parsers and renderers.
- `--strict` fails on errors and broken links, not on warnings.
- Design doc lives here; per-milestone plans go in `docs/superpowers/plans/`.

## 11. Left to the builder

Internal file layout inside `extensions/` and `site/`, exact option and
diagnostic wording, HTML structure and class names of new components, cache
key format, and the corpus generator for the benchmark.
