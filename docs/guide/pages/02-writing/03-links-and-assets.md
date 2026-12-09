---
description: Linking pages by file, and what the build checks.
tags: [writing]
---

# Links and assets

Link to another page by its file, relative to the current one. The build rewrites the link to the page's URL and keeps the anchor:

```md
See [the configuration](../03-site/01-configuration.md#fields).
```

## What is checked

Every `href` and `src` in every page:

- a link to a page file must name a page that exists;
- an `#anchor` must match an `id` on the page it points to;
- a relative path must be a file in the docs or static folder.

A failure is a `broken-link` error with the file and line. `build` still writes the site; `build --strict` and `check` exit 1.

## Images and files

A relative image or file next to your pages is copied into the build at the same path:

```md
![The sidebar on a phone](img/sidebar.png)
```

Files in `static/` are copied to the top of the site as they are. A `robots.txt` or `404.html` there replaces the generated one.
