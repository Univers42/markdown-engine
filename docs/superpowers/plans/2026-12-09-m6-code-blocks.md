# M6 — code blocks: info string, line features, `highlight` hook

Design §6. Opt-in: without `codeFrames` or `highlight` a code block renders exactly as before.

## Surface

- `parseCodeInfo(meta, lang?)` → `{ title, lines, showLineNumbers, startLine, diff }` from an info
  string such as `title="a.ts" {1,3-5} showLineNumbers=10 diff`. Never throws; input capped at 1024 chars.
- `codeFrames: true` — a `figure.md-code` with an optional `figcaption.md-code-title`, one
  `span.md-code-line` per line, `md-code-line-highlight` on the lines in `{…}`, `data-line` numbers with
  `showLineNumbers`, and `md-code-line-add` / `-del` in a diff.
- `highlight(code, lang) → html` — the host's highlighter; its HTML is trusted like an override's.
  A throw or a non-string result is reported (`render-error`) and the code is shown escaped.
  Spans left open across a line break are closed and reopened per line.

## Tasks

1. `tests/code-blocks.test.cjs` first; then `markdown/codeInfo.ts`, `markdown/renderers/codeFrame.ts`,
   the two options in `html.ts`.
2. Styles for `.md-code*`. Exports with `@example`. All gates. Commit, push, CI.

## Review focus

- `{`×100 000 in the info string stays linear (the cap); ranges beyond the block's length cost nothing.
- Title, language and info string are escaped; plain code is escaped when the hook is absent or fails.
- Limit, stated: no copy button yet — it needs a script, which arrives with the site runtime (M14).
