---
description: Build the command, write a page, build a site.
---

# Getting started

:::steps
1. **Build the command**
   From a clone of the engine: `npm ci && npm run build:site`. It writes one file, `site/dist/markengine.cjs`, that runs on Node 22.
2. **Write a page**
   Create `docs/index.md` in your project with a `# Title` and some text.
3. **Build the site**
   `node path/to/markengine.cjs build`. The site is written to `build/`.
4. **Work on it live**
   `node path/to/markengine.cjs dev` serves the site on `http://127.0.0.1:3000/` and reloads the page you are reading when you save.
:::

## A project's folders

```text title="my-project/"
markengine.config.mjs   optional settings
docs/                   the pages; folders become sidebar sections
  index.md              the home page, at /
  01-install.md         /install/
  02-guide/
    _category_.json     the section's label and position
    index.md            /guide/
    01-basics.md        /guide/basics/
static/                 copied as is to the top of the site
build/                  the output
```

Names starting with `_` or `.` are not pages. Files that a page links to, such as images, are copied next to it.

## Commands

| Command | What it does |
| --- | --- |
| `markengine build [folder] [--out dir] [--strict]` | Builds the site. `--strict` exits 1 on any error. |
| `markengine check [folder]` | Checks every page and link, writes nothing; exits 1 on any error. |
| `markengine dev [folder] [--port n]` | Builds into `.markengine/dev`, serves it, rebuilds on change. |

Every problem is printed with its file and line:

```text
docs/guide/basics.md:12:3 error broken-link: The link to intro.md#setup points to an anchor that does not exist.
```

Add `build/` and `.markengine/` to your `.gitignore`.
