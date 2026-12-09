# MarkEngine styles

`markengine.css` styles everything `renderHtml` emits with `classPrefix: "md"` inside a
`.markdown-body` wrapper. It holds no colour, font or size of its own: every visual value is a
`--md-*` variable, and a theme file gives them values.

```html
<link rel="stylesheet" href="styles/themes/light.css" />
<link rel="stylesheet" href="styles/themes/dark.css" />
<link rel="stylesheet" href="styles/markengine.css" />
```

```js
renderHtml(parse(source), { wrapperClass: "markdown-body", blockState: false });
```

`light.css` applies by default, `dark.css` follows the system setting, and
`<html data-theme="dark">` (or `light`, `high-contrast`) chooses one explicitly.

## Variables

| Purpose | Variables |
| --- | --- |
| Page colours | `--md-color-text`, `-bg`, `-muted`, `-surface`, `-border`, `-border-strong` |
| Links, focus | `--md-color-link`, `-link-hover`, `-focus` |
| Code, highlight | `--md-color-code-text`, `-code-bg`, `-mark-text`, `-mark-bg` |
| Callout accents | `--md-color-note`, `-tip`, `-info`, `-warning`, `-danger` |
| Type | `--md-font-body`, `-heading`, `-mono`, `--md-font-size` (`-small`, `-code`, `-hero`, `-h1`, `-h2`, `-h3`), `--md-font-weight-heading`, `--md-line-height` (`-heading`, `-code`) |
| Layout | `--md-content-width`, `--md-column-min`, `--md-space-1` to `--md-space-5`, `--md-radius`, `--md-radius-small`, `--md-shadow`, `--md-duration` |

## Writing a theme

Copy `themes/light.css`, change the selector to `[data-theme="mine"]`, and change the values.
`tests/styles.test.cjs` fails if a variable is missing, and requires `--md-color-text` and
`--md-color-link` on `--md-color-bg`, and `--md-color-code-text` on `--md-color-code-bg`,
to be 6-digit hex with a contrast of at least 4.5.

## Layout blocks

```markdown
:::columns
:::column 2
Wide column
:::
:::column
Narrow column
:::
:::

:::grid {cols=2}
:::card First
Text
:::
:::card Second
Text
:::
:::
```

`:::hero` centres an opening title and lead. Columns and grids wrap on narrow screens.

To restyle one node type without a theme, use the `classes` and `attributes` render options.
