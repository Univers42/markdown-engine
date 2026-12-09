"use strict";

// M3: render overrides, transforms, renderDocument and its error boundary.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { createRandom } = require("./support/seededRandom.cjs");

const E = loadMarkengine("index.ts");
const html = (source, options) => E.renderHtml(E.parse(source), options);

test("render: a heading and a paragraph override replace the default", () => {
  const out = html("# Title\n\nbody *x*", {
    render: {
      heading: (node, ctx) => `<h${node.level} class="t">${ctx.children()}</h${node.level}>`,
      paragraph: (node, ctx) => `<p class="p">${ctx.children()}</p>`,
    },
  });
  assert.strictEqual(out, '<h1 class="t">Title</h1>\n<p class="p">body <em>x</em></p>'.replace("<em>x</em>", E.renderHtml(E.parse("*x*")).replace(/^<p[^>]*>|<\/p>$/g, "")));
});

test("render: undefined keeps the default, for blocks and inlines", () => {
  const source = "# T\n\ntext [a](https://a.io) `c`\n\n- one";
  const pass = () => undefined;
  assert.strictEqual(
    html(source, { render: { heading: pass, paragraph: pass, link: pass, code: pass, text: pass, unordered_list: pass, list_item: pass } }),
    html(source),
  );
});

test("render: inline overrides for link, code, image and text", () => {
  const out = html("see [a](https://a.io) `c` ![alt](https://a.io/i.png)", {
    render: {
      link: (node, ctx) => `<a data-x href="${ctx.escape(node.href)}">${ctx.children()}</a>`,
      code: (node, ctx) => `<kbd>${ctx.escape(node.value)}</kbd>`,
      image: (node) => `<img data-alt="${node.alt}">`,
      text: (node, ctx) => ctx.escape(node.value.toUpperCase()),
    },
  });
  assert.match(out, /SEE <a data-x href="https:\/\/a\.io">A<\/a> <kbd>c<\/kbd> <img data-alt="alt">/);
});

test("render: ctx.default() is the default HTML and may be called twice without re-entering the override", () => {
  let calls = 0;
  const out = html("para", {
    render: {
      paragraph: (node, ctx) => {
        calls += 1;
        assert.strictEqual(ctx.default(), ctx.default());
        return `<section>${ctx.default()}</section>`;
      },
    },
  });
  assert.strictEqual(out, `<section>${html("para")}</section>`);
  assert.strictEqual(calls, 1);
});

test("render: an override five levels deep is called, with nested overrides inside ctx.default()", () => {
  const source = ":::box\n> - item\n>\n>   deep *x*\n:::";
  const seen = [];
  const out = html(source, {
    render: {
      container: (node, ctx) => `<box>${ctx.default()}</box>`,
      paragraph: (node, ctx) => {
        seen.push(ctx.children());
        return `<p data-deep>${ctx.children()}</p>`;
      },
      italic: (node, ctx) => `<i>${ctx.children()}</i>`,
    },
  });
  assert.ok(seen.includes("deep <i>x</i>"), JSON.stringify(seen));
  assert.match(out, /^<box><div class="md-container md-container-box"/);
  assert.match(out, /<p data-deep>deep <i>x<\/i><\/p>/);
});

test("render: list_item and task_item are overridable", () => {
  const out = html("- a\n- b\n\n- [x] done", {
    render: {
      list_item: (node, ctx) => `<li class="i">${ctx.children()}</li>`,
      task_item: (node, ctx) => `<li data-done="${node.checked}">${ctx.children()}</li>`,
    },
  });
  assert.strictEqual((out.match(/<li class="i">/g) ?? []).length, 2);
  assert.match(out, /<li data-done="true">done<\/li>/);
});

test("containers: by kind, with params and attributes; codeBlocks: by language in any case", () => {
  const out = html(":::note Title {id=n}\nbody\n:::\n\n```Mermaid\ngraph <a>\n```\n\n```js\nx\n```", {
    containers: {
      note: (node, ctx) => `<aside data-params="${ctx.escape(node.params ?? "")}" data-id="${node.attributes?.values.id ?? ""}">${ctx.children()}</aside>`,
    },
    codeBlocks: { mermaid: (node, ctx) => `<pre class="mermaid">${ctx.escape(node.value)}</pre>` },
  });
  assert.match(out, /^<aside data-params="Title \{id=n\}" data-id="n"><p[^>]*>body<\/p><\/aside>/);
  assert.match(out, /<pre class="mermaid">graph &lt;a&gt;<\/pre>/);
  assert.match(out, /<code class="language-js">x<\/code>/);
});

test("lookup order: containers/codeBlocks first, then render, then default; inherited keys find nothing", () => {
  const order = html(":::a\nx\n:::\n\n:::b\ny\n:::\n\n:::c\nz\n:::", {
    containers: { a: () => "<A>", b: () => undefined },
    render: { container: (node) => (node.kind === "c" ? undefined : `<R ${node.kind}>`) },
  });
  assert.strictEqual(order.split("\n").slice(0, 2).join("|"), "<A>|<R b>");
  assert.match(order, /md-container-c/);
  const source = ":::constructor\nx\n:::\n\n```toString\ny\n```\n\n```__proto__\nz\n```";
  assert.strictEqual(html(source, { containers: {}, codeBlocks: {}, render: {} }), html(source));
});

test("ctx: renderBlocks, renderInlines, escape, classPrefix and line", () => {
  const { blocks } = E.parseDocument("intro\n\n# Head\n\ntext [l](https://a.io)\n");
  const lines = [];
  const out = E.renderDocument(blocks, {
    classPrefix: "doc",
    render: {
      heading: (node, ctx) => {
        lines.push(["heading", ctx.line]);
        return `<h1>${ctx.renderInlines(node.children)}|${ctx.renderBlocks(E.parse("> q")).replace(/\n/g, "")}|${ctx.escape("<&>")}|${ctx.classPrefix}</h1>`;
      },
      link: (node, ctx) => {
        lines.push(["link", ctx.line]);
        return undefined;
      },
    },
  });
  assert.deepStrictEqual(lines, [["heading", 3], ["link", 5]]);
  assert.match(out.html, /<h1>Head\|<blockquote[^>]*><p[^>]*>q<\/p><\/blockquote>\|&lt;&amp;&gt;\|doc<\/h1>/);
  assert.deepStrictEqual(out.diagnostics, []);
});

test("transform: applied in order before rendering; headings are collected after", () => {
  const blocks = E.parse("# A\n\ndrop me\n\n## B");
  const out = E.renderDocument(blocks, {
    transform: [
      (list) => list.filter((node) => node.type !== "paragraph"),
      (list) => [...list, ...E.parse("### C")],
    ],
  });
  assert.doesNotMatch(out.html, /drop me/);
  assert.deepStrictEqual(out.headings.map((h) => [h.level, h.id, h.text]), [[1, "a", "A"], [2, "b", "B"], [3, "c", "C"]]);
  assert.strictEqual(E.renderHtml(blocks, { transform: [() => []] }), "");
  assert.strictEqual(blocks.length, 3);
});

test("transform: one that throws or returns a non-array is reported and skipped", () => {
  const blocks = E.parse("kept");
  const out = E.renderDocument(blocks, {
    transform: [() => { throw new Error("boom"); }, () => "nope", (list) => [...list, ...E.parse("added")]],
  });
  assert.match(out.html, /kept[\s\S]*added/);
  assert.deepStrictEqual(out.diagnostics.map((d) => [d.code, d.severity]), [["render-error", "error"], ["render-error", "error"]]);
  assert.match(out.diagnostics[0].message, /Transform 1 .*boom/);
  assert.match(out.diagnostics[1].message, /Transform 2 /);
  assert.doesNotThrow(() => E.renderHtml(blocks, { transform: [() => { throw new Error("boom"); }] }));
});

test("collectHeadings: nested headings in order, plain text, line with positions", () => {
  const source = "# One **bold** `code` [link](https://a.io) :joy:\n\n> ## In quote\n\n- item\n\n  ### In list\n\n:::box\n#### In box\n:::\n\n> [!note] t\n> ##### In callout\n";
  const headings = E.collectHeadings(E.parse(source, { positions: true }));
  assert.deepStrictEqual(headings.map((h) => [h.level, h.text.replace(/\p{Extended_Pictographic}/u, "E"), h.line]), [
    [1, "One bold code link E", 1],
    [2, "In quote", 3],
    [3, "In list", 7],
    [4, "In box", 10],
    [5, "In callout", 14],
  ]);
  assert.strictEqual(E.collectHeadings(E.parse("# A"))[0].line, undefined);
  assert.deepStrictEqual(E.collectHeadings(null), []);
});

test("renderDocument: without options, the HTML of renderHtml, no diagnostics, the headings", () => {
  const blocks = E.parse("# T\n\n- a\n\n| a |\n|---|\n| 1 |");
  assert.deepStrictEqual(E.renderDocument(blocks), {
    html: E.renderHtml(blocks),
    diagnostics: [],
    headings: [{ level: 1, id: "t", text: "T", line: undefined }],
  });
  const wrapped = { wrapperClass: "markdown-body", sanitizeHtml: true };
  assert.strictEqual(E.renderDocument(blocks, wrapped).html, E.renderHtml(blocks, wrapped));
});

test("error boundary: a throwing override costs one block its overrides, with its line", () => {
  const { blocks } = E.parseDocument("first\n\nsecond\n\nthird\n");
  const options = {
    render: {
      paragraph: (node, ctx) => {
        if (ctx.children() === "second") throw new Error("bad block");
        return `<p class="mine">${ctx.children()}</p>`;
      },
    },
  };
  const out = E.renderDocument(blocks, options);
  const plain = E.renderHtml(blocks).split("\n");
  assert.deepStrictEqual(out.html.split("\n"), ['<p class="mine">first</p>', plain[1], '<p class="mine">third</p>']);
  assert.strictEqual(out.diagnostics.length, 1);
  assert.deepStrictEqual([out.diagnostics[0].code, out.diagnostics[0].severity, out.diagnostics[0].line], ["render-error", "error", 3]);
  assert.match(out.diagnostics[0].message, /paragraph.*bad block/);
  assert.strictEqual(E.renderHtml(blocks, options), out.html);
});

test("error boundary: an override returning a number, null or an object is a failure", () => {
  for (const bad of [42, null, { html: "x" }, false]) {
    const out = E.renderDocument(E.parse("a `c`"), { render: { code: () => bad } });
    assert.strictEqual(out.html, E.renderHtml(E.parse("a `c`")));
    assert.strictEqual(out.diagnostics.length, 1, String(bad));
    assert.match(out.diagnostics[0].message, /override for "code" returned/);
  }
});

test("error boundary: ctx.report adds a diagnostic under renderDocument and nothing under renderHtml", () => {
  const options = {
    codeBlocks: {
      chart: (node, ctx) => {
        ctx.report({ code: "chart-empty", severity: "warning", message: "No data.", line: ctx.line });
        return "<figure></figure>";
      },
    },
  };
  const { blocks } = E.parseDocument("x\n\n```chart\n```\n");
  assert.deepStrictEqual(E.renderDocument(blocks, options).diagnostics, [
    { code: "chart-empty", severity: "warning", message: "No data.", line: 3 },
  ]);
  assert.match(E.renderHtml(blocks, options), /<figure><\/figure>/);
});

test("renderDocument: never throws, whatever it is given", () => {
  for (const input of [null, undefined, 42, "text", {}, [null, 7, { type: "nope" }, { type: "paragraph" }]]) {
    let out;
    assert.doesNotThrow(() => { out = E.renderDocument(input); }, JSON.stringify(input));
    assert.strictEqual(typeof out.html, "string");
    assert.ok(Array.isArray(out.headings));
  }
  assert.strictEqual(E.renderDocument(null).diagnostics[0].code, "render-error");
  const broken = E.renderDocument([{ type: "paragraph" }, { type: "code_block", lang: "", value: "ok <b>" }]);
  assert.strictEqual(broken.diagnostics.length, 1);
  assert.match(broken.html, /^<pre><\/pre>\n<pre[^>]*><code>ok &lt;b&gt;<\/code><\/pre>$/);
  const options = { render: null, containers: 7, codeBlocks: "x", transform: {} };
  assert.doesNotThrow(() => E.renderDocument(E.parse("# a\n\n:::b\n:::"), options));
});

test("fuzz: renderDocument with erratic overrides never throws on 200 documents", () => {
  const random = createRandom(0x0e771de5);
  const FRAGMENTS = ["# H", "> q", "- l", "1. o", "- [ ] t", "```js\nx\n```", "$$\ny\n$$", "| a | b |\n|---|---|\n| c | d |",
    ":::note", ":::", "[t](https://a.io)", "**b** *i* `c`", "![a](https://a.io/x.png)", "> [!note] hey", "Term\n: def", "text", "<b>x</b>"];
  const erratic = (node, ctx) => {
    const pick = random();
    if (pick < 0.3) return undefined;
    if (pick < 0.6) return `<x>${ctx.children()}</x>`;
    if (pick < 0.7) return ctx.default();
    if (pick < 0.8) return 7;
    if (pick < 0.9) return null;
    throw new Error("erratic");
  };
  const types = ["paragraph", "heading", "blockquote", "code_block", "unordered_list", "ordered_list", "task_list", "list_item",
    "task_item", "table", "callout", "container", "math_block", "definition_list", "text", "bold", "italic", "code", "link", "image"];
  const render = Object.fromEntries(types.map((type) => [type, erratic]));
  for (let sample = 0; sample < 200; sample++) {
    const parts = [];
    for (let i = 0; i < 1 + Math.floor(random() * 8); i++) parts.push(FRAGMENTS[Math.floor(random() * FRAGMENTS.length)]);
    const source = parts.join(random() < 0.5 ? "\n" : "\n\n");
    const { blocks } = E.parseDocument(source, { htmlSubset: sample % 2 === 0 });
    let out;
    assert.doesNotThrow(() => {
      out = E.renderDocument(blocks, { render, containers: { note: erratic }, codeBlocks: { js: erratic }, transform: [(list) => (random() < 0.1 ? 3 : list)] });
    }, `sample ${sample}: ${JSON.stringify(source)}`);
    assert.strictEqual(typeof out.html, "string");
    for (const diagnostic of out.diagnostics) assert.strictEqual(diagnostic.code, "render-error");
    assert.doesNotThrow(() => E.renderHtml(blocks, { render }));
  }
});
