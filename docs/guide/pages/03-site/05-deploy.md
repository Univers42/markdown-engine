---
title: SEO and deployment
description: What the build writes for search engines, and publishing to GitHub Pages.
---

## For search engines and link previews

Every page gets a `<title>`, a meta description, `og:title` and `og:description`. With `url` set, it also gets a canonical link and `og:url`, and the build writes `sitemap.xml` and `robots.txt`. A page's `image` becomes `og:image`.

The build always writes `404.html`, which GitHub Pages and most hosts serve for a missing page.

## Caching

The stylesheet, the script and the search index carry a hash of their content in their name, such as `markengine.3f2a9c1e.css`. A host can cache them forever; a new build links new names.

## GitHub Pages

```yaml title=".github/workflows/pages.yml"
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: github-pages
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22 }
      - run: node markengine.cjs build --strict
      - uses: actions/upload-pages-artifact@v3
        with: { path: build }
      - uses: actions/deploy-pages@v4
```

Set `baseUrl` to `/<repository>/` for a project site.
