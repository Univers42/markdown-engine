"use strict";

// M4: classes, attributes and blockState on the default renderer.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { createRandom } = require("./support/seededRandom.cjs");

const E = loadMarkengine("index.ts");
const html = (source, options) => E.renderHtml(E.parse(source), options);

const EVERYTHING = [
  "# H", "para [l](https://a.io) `c` ![i](https://a.io/i.png)", "> q", "```js\nx\n```", "- a", "1. b", "- [x] t", "---",
  "| a |\n|---|\n| 1 |", "> [!note] T\n> body", "$$\nx\n$$", "[^1]: note", "Term\n: def", "> [>] sum\n> body", ":::box\nin\n:::",
].join("\n\n");

test("classes: appended to the element of every block type, after the engine's own classes", () => {
  const types = ["heading", "paragraph", "blockquote", "code_block", "unordered_list", "ordered_list", "task_list", "thematic_break",
    "table", "callout", "math_block", "footnote_def", "definition_list", "toggle", "container", "list_item", "task_item", "link", "image", "code"];
  const out = html(EVERYTHING, { classes: Object.fromEntries(types.map((type) => [type, `x-${type}`])) });
  for (const type of types) assert.match(out, new RegExp(`class="[^"]*x-${type}"`), type);
  assert.match(out, /<h1 id="h" class="x-heading" data-block-state="[a-z]+">/);
  assert.match(out, /<ul class="md-task-list x-task_list" data-block-state/);
  assert.match(out, /<li class="md-task-item x-task_item"/);
  assert.match(out, /<div class="md-callout md-callout-note x-callout" data-block-state/);
  assert.match(out, /<div class="md-container md-container-box x-container" data-block-state/);
  assert.match(out, /<code class="inline-code x-code" data-inline-type="code"/);
  assert.match(out, /<a href="https:\/\/a\.io" class="x-link"/);
  assert.match(out, /<img src="https:\/\/a\.io\/i\.png" alt="i" class="x-image" \/>/);
  assert.doesNotMatch(out, /class="[^"]*"[^>]* class="/);
});

test("classes: a hostile value is escaped; an inherited key adds nothing", () => {
  assert.match(html("p", { classes: { paragraph: 'a"><script>' } }), /^<p class="a&quot;&gt;&lt;script&gt;" data-block-state/);
  assert.strictEqual(html("p", { classes: Object.create({ paragraph: "inherited" }) }), html("p"));
  assert.strictEqual(html("p", { classes: { paragraph: "  " } }), html("p"));
});

test("attributes: added to the node's element; true is bare; false, null and undefined write nothing", () => {
  const out = html("# T\n\ntext", {
    attributes: (node) => (node.type === "heading"
      ? { "data-level": node.level, hidden: true, lang: false, dir: null, title: undefined, style: "color:red", "aria-label": 'a "b" <c>' }
      : undefined),
  });
  assert.match(out, /^<h1 id="t" data-level="1" hidden style="color:red" aria-label="a &quot;b&quot; &lt;c&gt;" data-block-state="[a-z]+">T<\/h1>\n<p data-block-state/);
});

test("attributes: event handlers, invalid names and names the engine writes are dropped and reported", () => {
  const options = {
    attributes: (node) => {
      if (node.type === "paragraph") return { onclick: "x()", ONLOAD: "y()", "a b": "1", "x>y": "2", "": "3", ok: "kept" };
      if (node.type === "heading") return { id: "mine", class: "extra" };
      if (node.type === "link") return { href: "javascript:alert(1)", rel: "x", "data-ok": "1" };
      return undefined;
    },
    classes: { heading: "first" },
  };
  const { blocks } = E.parseDocument("# T\n\ntext [l](https://a.io)\n");
  const out = E.renderDocument(blocks, options);
  assert.match(out.html, /^<h1 id="t" class="first extra" data-block-state/);
  assert.match(out.html, /<p ok="kept" data-block-state/);
  assert.match(out.html, /<a href="https:\/\/a\.io" target="_blank" rel="noopener noreferrer" data-ok="1">/);
  assert.doesNotMatch(out.html, /onclick|onload|javascript|mine/i);
  assert.deepStrictEqual(out.diagnostics.map((d) => [d.code, d.severity, d.line]), [
    ["dropped-attribute", "warning", 1],
    ...Array.from({ length: 5 }, () => ["dropped-attribute", "warning", 3]),
    ["dropped-attribute", "warning", undefined],
    ["dropped-attribute", "warning", undefined],
  ]);
  assert.doesNotThrow(() => E.renderHtml(blocks, options));
});

test("attributes: a function that throws is reported and the node keeps its classes", () => {
  const options = { classes: { paragraph: "c" }, attributes: () => { throw new Error("nope"); } };
  const { blocks } = E.parseDocument("one\n\ntwo\n");
  const out = E.renderDocument(blocks, options);
  assert.strictEqual(out.html, '<p class="c" data-block-state="reading">one</p>\n<p class="c" data-block-state="reading">two</p>'.replaceAll("reading", /data-block-state="([a-z]+)"/.exec(E.renderHtml(blocks))[1]));
  assert.deepStrictEqual(out.diagnostics.map((d) => [d.code, d.line]), [["render-error", 1], ["render-error", 3]]);
  assert.match(out.diagnostics[0].message, /nope/);
  assert.strictEqual(E.renderHtml(blocks, options), out.html);
});

test("blockState: false leaves out data-block-state and data-mode, and nothing else", () => {
  const withState = html(EVERYTHING, { wrapperClass: "markdown-body" });
  const without = html(EVERYTHING, { wrapperClass: "markdown-body", blockState: false });
  assert.doesNotMatch(without, /data-block-state|data-mode/);
  assert.strictEqual(without, withState.replace(/ data-block-state="[a-z]+"/g, "").replace(/ data-mode="[a-z]+"/, ""));
  assert.match(without, /^<article class="markdown-body">\n<h1 id="h">H<\/h1>/);
  assert.strictEqual(html(EVERYTHING, { blockState: undefined }), html(EVERYTHING));
});

test("styling composes with overrides: ctx.default() carries the classes", () => {
  const out = html("para", { classes: { paragraph: "c" }, render: { paragraph: (node, ctx) => `<div>${ctx.default()}</div>` }, blockState: false });
  assert.strictEqual(out, '<div><p class="c">para</p></div>');
});

test("fuzz: classes, erratic attributes and blockState: false on 200 documents", () => {
  const random = createRandom(0x57a71e5);
  const FRAGMENTS = EVERYTHING.split("\n\n").concat(["<b onclick=x>t</b>", "**b** *i*", "text"]);
  const RECORDS = [
    () => ({ "data-a": "1", hidden: true }),
    () => ({ onclick: "alert(1)", onMouseOver: "x", "on": "y" }),
    () => ({ 'x" onload="z': "1", "a>b": "<", style: '"><script>' }),
    () => null,
    () => "string",
    () => ({ class: 'c" onfocus="x' }),
    () => { throw new Error("erratic"); },
  ];
  const types = ["heading", "paragraph", "blockquote", "code_block", "unordered_list", "ordered_list", "task_list", "thematic_break",
    "table", "callout", "math_block", "footnote_def", "definition_list", "toggle", "container", "list_item", "task_item", "link", "image", "code"];
  const classes = Object.fromEntries(types.map((type) => [type, `k-${type}`]));
  for (let sample = 0; sample < 200; sample++) {
    const parts = [];
    for (let i = 0; i < 1 + Math.floor(random() * 8); i++) parts.push(FRAGMENTS[Math.floor(random() * FRAGMENTS.length)]);
    const source = parts.join("\n\n");
    const { blocks } = E.parseDocument(source);
    let out;
    assert.doesNotThrow(() => {
      out = E.renderDocument(blocks, { classes, blockState: false, attributes: () => RECORDS[Math.floor(random() * RECORDS.length)]() });
    }, `sample ${sample}: ${JSON.stringify(source)}`);
    assert.doesNotMatch(out.html, /data-block-state/);
    for (const tag of out.html.match(/<[a-zA-Z][^>]*>/g) ?? []) {
      assert.doesNotMatch(tag.replace(/"[^"]*"/g, '""'), /\son[a-z]*\s*=/i, `sample ${sample}: ${tag}`);
    }
  }
});
