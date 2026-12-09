---
description: Build times measured against Docusaurus.
---

# Performance

MarkEngine renders every page in one Node process, with no bundler. A corpus of 1,000 pages made from the engine's README (long pages, many code blocks) builds in **1.14 s** with 0.54 GB of memory.

## Against Docusaurus

A corpus of 1,001 plain pages that both tools read, three cold runs each, from `bench/site-vs-docusaurus/`:

| Tool | Wall time | Peak memory |
| --- | --- | --- |
| MarkEngine | 0.55–0.61 s | 171–174 MB |
| Docusaurus 3.10 | 27.9–32.8 s | 3.6–3.9 GB |

Docusaurus also bundles a React app that navigates between pages in the browser; MarkEngine writes static pages and a 2 KB script. The table compares what each tool does to turn the same Markdown into a site, not identical work.

## Rebuilds

`markengine dev` rebuilds the whole site on every change: at these speeds a cache would save little.
