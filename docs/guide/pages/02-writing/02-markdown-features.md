---
title: Markdown features
description: Admonitions, tabs, steps, stats, timelines, code frames and the rest.
tags: [writing]
---

Everything in CommonMark and GitHub Markdown works: tables, task lists, footnotes, strikethrough. On top of that:

[[toc]]

## Admonitions

```md
> [!TIP] A tip with a title
> Body text, **Markdown** included.
```

> [!TIP] A tip with a title
> Body text, **Markdown** included.

The types are `NOTE`, `TIP`, `IMPORTANT`, `WARNING` and `CAUTION`.

## Code

````md
```ts title="greet.ts" {2}
export function greet(name: string): string {
  return `Hello, ${name}`;
}
```
````

```ts title="greet.ts" {2}
export function greet(name: string): string {
  return `Hello, ${name}`;
}
```

The info string takes a `title`, highlighted lines (`{1,3-5}`), `showLineNumbers` and `diff`.

## Tabs

A `:::tabs` block holds `:::tab Label` blocks, or code fences, which take their title as the label:

:::tabs
:::tab npm
`npm run build:site`
:::
:::tab From a clone
`git clone … && npm ci && npm run build:site`
:::
:::

## Steps

:::steps
1. **Write** the page.
2. **Check** it with `markengine check`.
3. **Ship** the `build/` folder.
:::

## Stats

```md
:::stats
:::stat
**1.1 s**
to build 1,000 pages
:::
:::
```

## Timeline

:::timeline
- **M9** The site core: config, routes, layout.
- **M12** Search, built at build time.
- **M14** Themes, SEO files, hashed assets.
:::

## Cards and grids

`:::grid` lays out `:::card Title` blocks; `:::columns` with `:::column 3` and `:::column 2` splits the width 3 to 2.

## Quotes and figures

`:::quote` sets a block quote large; `:::figure` gives an image its caption.

## Attributes

Any block opener takes `{.class #id --custom-property=value}`; a heading takes `{#id}`:

```md
## Install {#setup}

:::grid {.wide --columns=3}
```

## Styles in the page

A `css style` fence becomes a `<style>` element, for a page's own touches:

````md
```css style
.md-container-stats { --md-color-link: crimson; }
```
````

## Table of contents

A paragraph that is just `[[toc]]` becomes the list of the page's headings, as at the top of this page.
