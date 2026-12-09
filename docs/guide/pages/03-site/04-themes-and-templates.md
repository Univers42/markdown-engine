---
description: Light, dark, high contrast, and replacing parts of the page.
---

# Themes and templates

## Themes

Pages follow the reader's system setting. The button in the header cycles **Auto**, **Light**, **Dark** and **High contrast**, and the choice is kept for the next visit.

Colours are CSS custom properties such as `--md-color-link` and `--md-color-bg`. Change them in a page's `css style` fence, or for the whole site in a stylesheet from `static/` linked through the `css` front matter field.

## Templates

Each part of the page is a function `(page, site) => string`. Replace one in the config:

```js title="markengine.config.mjs"
export default {
  templates: {
    footer: (page, site) => `<footer class="me-footer">© ${new Date().getFullYear()} ${site.config.title}</footer>`,
  },
};
```

The parts are `page`, `head`, `header`, `footer`, `sidebar`, `breadcrumbs`, `toc`, `pageFooter` and `pager`. A template returns HTML: escape any text it takes from a page.
