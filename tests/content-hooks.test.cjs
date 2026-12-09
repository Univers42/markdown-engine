"use strict";

// M8: math, diagram and front-matter hooks, and the docs preset. Unset, a
// hook changes nothing; a hook that throws costs its block, never the page.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");
const render = (src, opts) => E.renderHtml(E.parse(src), { blockState: false, ...opts });
const doc = (src, opts) => E.renderDocument(E.parse(src), { blockState: false, ...opts });

const tex = (source, display) => `<k d="${display}">${source}</k>`;

test("math: without the hook, math keeps its default output", () => {
  assert.strictEqual(render("$$\nx^2\n$$"), '<div class="md-math-block">x^2</div>');
});

test("math: the hook renders block and inline math", () => {
  assert.strictEqual(render("$$\nx^2\n$$", { math: tex }), '<div class="md-math-block"><k d="true">x^2</k></div>');
  assert.strictEqual(render("Area $a<b$ here", { math: tex }), '<p>Area <span class="md-math-inline"><k d="false">a<b</k></span> here</p>');
});

test("math: a failing or empty hook shows the source and reports", () => {
  const thrown = doc("$$\nx^2\n$$", { math: () => { throw new Error("bad tex"); } });
  assert.strictEqual(thrown.html, '<div class="md-math-block">x^2</div>');
  assert.match(thrown.diagnostics[0].message, /bad tex/);
  assert.strictEqual(render("$a<b$", { math: () => null }), '<p><span class="md-math-inline">a&lt;b</span></p>');
});

test("diagram: the hook gets diagram fences only, null keeps the code", () => {
  const diagram = (kind, source) => (kind === "mermaid" ? `<svg data-src="${source.length}"></svg>` : null);
  assert.strictEqual(
    render("```mermaid\ngraph TD\n```", { diagram }),
    '<div class="md-diagram md-diagram-mermaid"><svg data-src="8"></svg></div>',
  );
  assert.ok(render("```dot\na->b\n```", { diagram }).startsWith("<pre"));
  let calls = 0;
  render("```js\nx\n```", { diagram: () => { calls++; return "<svg/>"; } });
  assert.strictEqual(calls, 0);
});

test("diagram: a failing hook shows the code and reports", () => {
  const out = doc("```mermaid\ngraph TD\n```", { diagram: () => { throw new Error("no browser"); } });
  assert.ok(out.html.includes("graph TD"));
  assert.match(out.diagnostics[0].message, /no browser/);
});

test("front matter: the raw text always, the data through the hook", () => {
  const src = "---\ntitle: Austerlitz\n---\n\n# Hi";
  assert.deepStrictEqual(doc(src).frontMatter, { text: "title: Austerlitz", data: undefined });
  const parsed = doc(src, { frontMatter: (text) => ({ title: text.split(": ")[1] }) }).frontMatter;
  assert.deepStrictEqual(parsed, { text: "title: Austerlitz", data: { title: "Austerlitz" } });
  assert.strictEqual(doc("# Hi").frontMatter, undefined);
  const failed = doc(src, { frontMatter: () => { throw new Error("bad yaml"); } });
  assert.strictEqual(failed.frontMatter.data, undefined);
  assert.match(failed.diagnostics[0].message, /bad yaml/);
});

test("docs preset: every documentation feature on, the caller's options win", () => {
  const options = E.docsPreset({ wrapperClass: "page" });
  const html = E.renderHtml(E.parse("[[toc]]\n\n## Intro {.lead}\n\n:::tabs\n```js\nx\n```\n:::"), options);
  assert.match(html, /^<article class="page">/);
  assert.match(html, /<h2 id="intro" class="lead">Intro<a class="md-heading-anchor"/);
  assert.match(html, /md-container-toc/);
  assert.match(html, /md-tab-input/);
  assert.ok(!html.includes("data-block-state"));
  assert.strictEqual(options.trustedHtml, undefined);
});
