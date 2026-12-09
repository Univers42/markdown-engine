---
description: How folders become the sidebar.
---

# Navigation

The sidebar is the docs folder's tree. Each folder is a section; its `index.md` is the section's own page.

## Order

Entries sort by `sidebar_position`, then by the file's number prefix, then by label, with numbers in labels compared as numbers. The prefix leaves the URL: `02-guide/01-basics.md` is `/guide/basics/`.

## Sections

A `_category_.json` in a folder sets its section:

```json title="docs/02-guide/_category_.json"
{ "label": "The guide", "position": 2, "collapsed": false }
```

A section is open when it holds the current page, or when `collapsed` is `false`.

## On every page

- **Breadcrumbs** from the sidebar's trail to the page.
- **On this page**: the `##` and `###` headings, with the section being read marked as you scroll. Shown from two headings up, and on screens 60rem wide or more.
- **Previous and next** in sidebar order.
- **Tags**, **Edit this page** and **Last updated** at the foot, when set.

Below 48rem the sidebar folds behind the **Menu** button, which works without JavaScript.
