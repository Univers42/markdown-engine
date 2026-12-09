# M15 — User guide and the Docusaurus benchmark

Spec: `docs/superpowers/specs/2026-12-09-docs-generator-design.md` §8.

## Done when

- `docs/guide/` is the user guide, built by the engine: getting started,
  front matter, Markdown features, links, configuration, navigation, search,
  themes and templates, SEO and deployment, performance.
- CI builds it with `--strict` on every push (`ci.yml`, "User guide").
- `.github/workflows/guide.yml` publishes it to GitHub Pages from `main`
  (`configure-pages` with `enablement: true`); not run before the merge.
- `bench/site-vs-docusaurus/run.sh` builds a 1,001-page corpus with both
  tools. Measured, three cold runs: MarkEngine 0.55–0.61 s / 171–174 MB,
  Docusaurus 3.10.2 27.9–32.8 s / 3.6–3.9 GB (see its README).

## Found while writing the guide

- Links name files, number prefix included: the checker caught five of mine.
- The home page sorted last in the sidebar; it now leads unless it sets
  `sidebar_position`.
- The header overflowed at 390px; the search box now takes the space left.

## Calls

- The Docusaurus install lives in `bench/site-vs-docusaurus/docusaurus/` with
  its own `package.json` (exact versions, no lock file committed): the engine
  gains no dependency, and CI does not run it.
- Docusaurus 3.7 fails on current webpack (ProgressPlugin schema), so 3.10.2.
