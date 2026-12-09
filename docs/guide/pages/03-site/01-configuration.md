---
description: Every field of markengine.config.mjs.
---

# Configuration

`markengine.config.mjs` at the project's root is optional. Its default export overrides the defaults:

```js title="markengine.config.mjs"
export default {
  title: "My project",
  url: "https://example.org",
  baseUrl: "/my-project/",
  editUrl: "https://github.com/me/my-project/edit/main/docs/",
  lastUpdated: true,
};
```

## Fields {#fields}

| Field | Default | Meaning |
| --- | --- | --- |
| `title` | the folder's name | The site's name, in the header and every `<title>`. |
| `description` | `""` | The description for pages without their own. |
| `lang` | `"en"` | The `lang` of every page. |
| `url` | `""` | The origin. Set it to get canonical links, `og:url`, `sitemap.xml` and `robots.txt`. |
| `baseUrl` | `"/"` | The path the site lives under, such as `/project/` on GitHub Pages. |
| `docsDir` | `"docs"` | The pages. |
| `outDir` | `"build"` | The output. |
| `staticDir` | `"static"` | Copied to the top of the output. |
| `editUrl` | `""` | Prefix of the "Edit this page" link; the page's file is appended. |
| `lastUpdated` | `false` | "Last updated on" from each file's last git commit. |
| `search` | `true` | `false` writes no index and no search box. |
| `headTags` | `[]` | Raw HTML added at the end of every `<head>`: fonts, your own stylesheets and scripts. Not escaped. |
| `strings` | English | The interface's words, for a site in another language. Give only the ones you change, such as `{ onThisPage: "En esta página", copy: "Copiar" }`; `site/config.ts` lists every key. |
| `render` | `{}` | Options for the renderer, such as a `highlight(code, lang)` function. |
| `templates` | `{}` | Replace any part of the page; see [Themes and templates](04-themes-and-templates.md). |
