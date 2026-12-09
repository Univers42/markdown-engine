# M10 — Sidebar, page contents, breadcrumbs, previous/next, Docusaurus fields

## Done when

- The sidebar is built from the docs folder tree: a folder is a category, its
  `index`/`README` page is the category's link, `_category_.json` gives
  `label`, `position`, `collapsed`. Entries sort by `sidebar_position`, else
  the number prefix of the name (`01-intro`), then label. Number prefixes
  are dropped from routes.
- Categories are `<details>`, open on the current page's trail: no script.
- Below 48rem the sidebar sits behind a "Menu" label for a checkbox.
- Page contents (h2–h3 with ids, two or more), breadcrumbs from the sidebar
  trail, previous/next in sidebar order.
- Front matter: `sidebar_label`, `sidebar_position`, `tags` (with generated
  `/tags/` and `/tags/<tag>/` pages). Config: `editUrl`, `lastUpdated` (date
  of the file's last commit, read from git).
- A one-page site shows no sidebar, menu or pager.

## Calls

- The contents column has no scroll highlight yet: that needs the site
  script, which arrives with its size gate in M14.
