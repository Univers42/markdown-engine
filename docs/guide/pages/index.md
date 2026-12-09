---
title: MarkEngine
sidebar_label: Introduction
description: Write Markdown, get a fast documentation site.
---

:::hero
# MarkEngine

**Markdown in, a documentation site out.** One command builds a folder of pages into static HTML with a sidebar, search, themes and checked links. No framework runs in the reader's browser: the whole script is under 2 KB gzipped.

[Get started →](01-getting-started.md)
:::

:::stats
:::stat
**1.1 s**
to build 1,000 pages
:::
:::stat
**< 2 KB**
of script, gzipped
:::
:::stat
**0**
runtime dependencies
:::
:::

## What you get

:::grid
:::card Pages from Markdown
Front matter, admonitions, tabs, steps, timelines, code frames with titles and highlighted lines. See [Markdown features](02-writing/02-markdown-features.md).
:::
:::card Navigation from folders
Folders become sidebar sections; number prefixes order them. Breadcrumbs, page contents and previous/next come free. See [Navigation](03-site/02-navigation.md).
:::
:::card Errors before readers see them
A link to a missing page or anchor is reported with its file and line. `--strict` fails the build. See [Links and assets](02-writing/03-links-and-assets.md).
:::
:::card Readable without JavaScript
The sidebar folds with `<details>`, the mobile menu is a checkbox. The script adds search, the theme switch and copy buttons.
:::
:::

## This guide

It is built by MarkEngine from [`docs/guide`](https://github.com/Univers42/markdown-engine/tree/main/docs/guide), with `--strict`, on every push.
