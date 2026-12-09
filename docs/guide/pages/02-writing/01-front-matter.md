---
title: Pages and front matter
description: The fields a page can set at its top.
---

A page is a `.md`, `.omd` or `.markdown` file. Its URL comes from its path: `guide/01-basics.md` is `/guide/basics/`, and `index.md` or `README.md` is its folder's URL.

Front matter goes between two `---` lines at the very top:

```yaml title="docs/guide/basics.md"
---
title: The basics
description: What every page needs.
sidebar_label: Basics
sidebar_position: 1
tags: [start, writing]
---
```

| Field | Effect |
| --- | --- |
| `title` | The page's title. Without it, the first `#` heading, then the file name. |
| `description` | The meta description and `og:description`. |
| `slug` | The URL: absolute (`/start/`) or relative to the folder (`start`). |
| `sidebar_label` | The name in the sidebar and breadcrumbs. |
| `sidebar_position` | Order in the sidebar; else the file's number prefix. |
| `tags` | Links at the foot of the page, and a page per tag under `/tags/`. |
| `hide_title` | No `<h1>` from the title when the page has no `#` heading. |
| `draft` | `true` leaves the page out of the build. |
| `image` | The `og:image` for link previews. |
| `noindex` | Out of the sitemap, with `<meta name="robots" content="noindex">`. |
| `search` | `false` leaves the page out of search. |
| `css` | One stylesheet URL or a list, linked in the page's `<head>`. |

The front matter reader takes `key: value` lines, quoted strings, `[a, b]` lists and `- item` lists. A line it cannot read is reported with its line number.
