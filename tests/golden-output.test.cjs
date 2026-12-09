"use strict";

// Pins the default output of parse + renderHtml. A diff here means existing
// callers would see a change: regenerate with UPDATE_GOLDEN=1 only for a
// deliberate one, and say why in the commit.
const test = require("node:test");
const assert = require("node:assert");
const { readFileSync, writeFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");
const dir = join(__dirname, "fixtures", "golden");
const corpus = readFileSync(join(dir, "corpus.md"), "utf8");
const frontMatter = `---\ntitle: Golden\n---\n${corpus}`;

const CASES = {
  default: () => {
    const blocks = E.parse(frontMatter);
    return { ast: blocks, html: E.renderHtml(blocks) };
  },
  "html-subset": () => {
    const blocks = E.parse(corpus, { htmlSubset: true });
    return { ast: blocks, html: E.renderHtml(blocks) };
  },
  "wrapped-sanitized": () => {
    const blocks = E.parse(corpus);
    return {
      ast: blocks,
      html: E.renderHtml(blocks, { wrapperClass: "markdown-body", sanitizeHtml: true, classPrefix: "doc" }),
    };
  },
};

for (const [name, run] of Object.entries(CASES)) {
  test(`golden: ${name} output matches the pinned files`, () => {
    const { ast, html } = run();
    const astText = `${JSON.stringify(ast, null, 1)}\n`;
    const astPath = join(dir, `${name}.ast.json`);
    const htmlPath = join(dir, `${name}.html`);
    if (process.env.UPDATE_GOLDEN === "1" || !existsSync(astPath)) {
      assert.ok(process.env.UPDATE_GOLDEN === "1", `missing ${astPath}: run with UPDATE_GOLDEN=1`);
      writeFileSync(astPath, astText);
      writeFileSync(htmlPath, html);
      return;
    }
    assert.strictEqual(astText, readFileSync(astPath, "utf8"));
    assert.strictEqual(html, readFileSync(htmlPath, "utf8"));
  });
}
