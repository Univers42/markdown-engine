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

## Content blocks

| Write | Get |
| --- | --- |
| `:::hero` holding two `:::column` | text beside a picture, stacked when narrow |
| `:::stats` holding `:::stat` with `**52**` then a caption | a band of large figures |
| `:::timeline` holding a list of `**1804** event` | a dated line with a dot per event |
| `:::quote` holding a `> blockquote` | a large centred pull quote |
| `:::compare` holding two `:::column` | two sides, the first tinted as gains, the last as costs |
| `:::grid {.numbered}` | cards counted 01, 02, … |
| `:::figure` holding an image, then a caption paragraph | a wide picture, its caption muted below |
| `:::steps` holding an ordered list | numbered discs joined by a line |
| `:::tabs` holding `:::tab Name` blocks or code blocks | tabs without a script, with the `tabs: true` render option; a code block is named by its `title`, else its language |
| `wrapperClass: "markdown-body md-numbered"` | numbered sections and contents; `--md-chapter-label: "Chapter "` adds a word |

`{.numbered}` and the other `{.class #id --property=value}` tokens need the `blockAttributes: true`
render option; without it the brace group stays in `data-params` as before.

## Making it yours

The stylesheet sits in the cascade layers `markengine.theme` and `markengine.base`. Any CSS of
your own that is not in a layer wins over both, whatever its selector, so
`.md-container-card { border-radius: 0 }` is enough. Other ways in, from widest to narrowest:

- a theme, or a few `--md-*` values on `:root`;
- `classes` and `attributes` render options: one node type everywhere;
- `blockAttributes: true`: `:::card Title {.victory #austerlitz --md-color-link=crimson}` on one block;
- the `headingAttributes()` transform: `## Waterloo {.defeat #w1815}` on one heading;
- `styleBlocks: true`: a ```` ```css style ```` fence in the document becomes a `<style>` element;
- `trustedHtml: true`: raw HTML blocks are written as they are.

The last two are for documents you trust, such as your own site: they let the document's author
put any CSS or HTML on the page.
