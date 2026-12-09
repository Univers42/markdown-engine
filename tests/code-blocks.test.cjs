"use strict";

// M6: the code-block info string, code frames and the highlight hook.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { createRandom } = require("./support/seededRandom.cjs");

const E = loadMarkengine("index.ts");
const PLAIN = { blockState: false };
const html = (source, options) => E.renderHtml(E.parse(source), { ...PLAIN, ...options });
const fence = (info, code) => `\`\`\`${info}\n${code}\n\`\`\``;

test("parseCodeInfo: title, line ranges, line numbers and diff", () => {
  assert.deepStrictEqual(E.parseCodeInfo('title="src/a b.ts" {1,3-5} showLineNumbers'), {
    title: "src/a b.ts", lines: [[1, 1], [3, 5]], showLineNumbers: true, startLine: 1, diff: false,
  });
  assert.deepStrictEqual(E.parseCodeInfo("title='x' showLineNumbers=10 diff"), { title: "x", lines: [], showLineNumbers: true, startLine: 10, diff: true });
  assert.deepStrictEqual(E.parseCodeInfo("title=a.ts {7}"), { title: "a.ts", lines: [[7, 7]], showLineNumbers: false, startLine: 1, diff: false });
  assert.strictEqual(E.parseCodeInfo(undefined, "DIFF").diff, true);
  assert.strictEqual(E.parseCodeInfo("", "js").diff, false);
});

test("parseCodeInfo: rubbish is ignored, never thrown on, and stays linear", () => {
  const EMPTY = { title: undefined, lines: [], showLineNumbers: false, startLine: 1, diff: false };
  for (const bad of [undefined, null, 42, {}, "", "   ", "{}", "{a-b,,-3,5-}", "title=", "=== {{{", "{9999999999}"]) {
    assert.deepStrictEqual(E.parseCodeInfo(bad), EMPTY, JSON.stringify(bad));
  }
  assert.deepStrictEqual(E.parseCodeInfo("{5-3, 2 , 0}").lines, [[3, 5], [2, 2]]);
  assert.strictEqual(E.parseCodeInfo(`{${"1,".repeat(500)}1}`).lines.length, 64);
  const start = process.hrtime.bigint();
  E.parseCodeInfo("{".repeat(100000));
  E.parseCodeInfo('title="'.repeat(20000));
  assert.ok(Number(process.hrtime.bigint() - start) / 1e6 < 200);
});

test("default output is unchanged without the options", () => {
  const source = fence('ts title="a.ts" {1}', "const a = 1;");
  assert.strictEqual(html(source), '<pre data-meta="title=&quot;a.ts&quot; {1}"><code class="language-ts">const a = 1;</code></pre>');
  assert.strictEqual(html(source, { codeFrames: false, highlight: undefined }), html(source));
});

test("codeFrames: a figure with a title, one span per line, highlighted and numbered lines", () => {
  const out = html(fence('ts title="a <b>.ts" {2-3} showLineNumbers=9', "one\n<two>\n\nfour"), { codeFrames: true });
  assert.strictEqual(out, [
    '<figure class="md-code" data-lang="ts">',
    '<figcaption class="md-code-title">a &lt;b&gt;.ts</figcaption>',
    '<pre class="md-code-numbered"><code class="language-ts"><span class="md-code-line" data-line="9">one</span>',
    '<span class="md-code-line md-code-line-highlight" data-line="10">&lt;two&gt;</span>',
    '<span class="md-code-line md-code-line-highlight" data-line="11"></span>',
    '<span class="md-code-line" data-line="12">four</span></code></pre>',
    "</figure>",
  ].join("\n"));
  assert.strictEqual(html(fence("", "x"), { codeFrames: true }), '<figure class="md-code">\n<pre><code><span class="md-code-line">x</span></code></pre>\n</figure>');
  assert.match(html(fence("js {99,1000000}", "x"), { codeFrames: true, classPrefix: "doc" }), /^<figure class="doc-code" data-lang="js">\n<pre><code class="language-js"><span class="doc-code-line">x<\/span>/);
});

test("codeFrames: a diff marks added and removed lines, not the file headers", () => {
  const out = html(fence("diff", "--- a.txt\n+++ b.txt\n-old\n+new\n same"), { codeFrames: true });
  assert.match(out, /<span class="md-code-line">--- a\.txt<\/span>\n<span class="md-code-line">\+\+\+ b\.txt<\/span>\n<span class="md-code-line md-code-line-del">-old<\/span>\n<span class="md-code-line md-code-line-add">\+new<\/span>\n<span class="md-code-line"> same<\/span>/);
  assert.match(html(fence("js diff", "+a"), { codeFrames: true }), /md-code-line-add/);
});

test("codeFrames compose with classes, attributes, blockState and overrides", () => {
  const out = E.renderHtml(E.parse(fence("js", "x")), { codeFrames: true, classes: { code_block: "mine" }, attributes: () => ({ "data-x": "1" }) });
  assert.match(out, /^<figure class="md-code mine" data-lang="js" data-x="1" data-block-state="[a-z]+">/);
  const wrapped = html(fence("js", "x"), { codeFrames: true, codeBlocks: { js: (node, ctx) => `<div>${ctx.default()}</div>` } });
  assert.match(wrapped, /^<div><figure class="md-code"/);
});

test("highlight: the hook's HTML is used; alone it keeps the plain pre", () => {
  const highlight = (code, lang) => `<span class="k" data-lang="${lang}">${code.replace(/</g, "&lt;")}</span>`;
  assert.strictEqual(html(fence("js", "a<b"), { highlight }), '<pre><code class="language-js"><span class="k" data-lang="js">a&lt;b</span></code></pre>');
  assert.strictEqual(html(fence("", "a"), { highlight }), '<pre><code><span class="k" data-lang="">a</span></code></pre>');
});

test("highlight: spans open across a line break are closed and reopened on each line", () => {
  const highlight = () => '<span class="c">/* one\ntwo <b>x\ny</b> */</span>\nend';
  const out = html(fence("js", "1\n2\n3\n4"), { highlight, codeFrames: true });
  assert.match(out, /<span class="md-code-line"><span class="c">\/\* one<\/span><\/span>\n<span class="md-code-line"><span class="c">two <b>x<\/b><\/span><\/span>\n<span class="md-code-line"><span class="c"><b>y<\/b> \*\/<\/span><\/span>\n<span class="md-code-line">end<\/span>/);
});

test("highlight: a hook that throws or returns rubbish is reported and the code is shown escaped", () => {
  const { blocks } = E.parseDocument(`text\n\n${fence("js", "<a>")}\n`);
  const hooks = [[() => { throw new Error("no grammar"); }, 1], [() => 42, 1], [() => null, 0], [() => undefined, 0]];
  for (const [highlight, reports] of hooks) {
    const out = E.renderDocument(blocks, { ...PLAIN, highlight });
    assert.strictEqual(out.html, '<p>text</p>\n<pre><code class="language-js">&lt;a&gt;</code></pre>');
    assert.deepStrictEqual(out.diagnostics.map((d) => [d.code, d.line]), reports ? [["render-error", 3]] : []);
    assert.doesNotThrow(() => E.renderHtml(blocks, { highlight, codeFrames: true }));
  }
  assert.deepStrictEqual(E.parseCodeInfo("showLineNumbers=abc"), { title: undefined, lines: [], showLineNumbers: true, startLine: 1, diff: false });
});

test("fuzz: code frames on 200 random info strings and bodies never throw and escape everything", () => {
  const random = createRandom(0xc0de);
  const PIECES = ['title="', "'", '"', "{", "}", "1", "-", ",", "showLineNumbers", "=", "diff", " ", "<script>", "&", "9999999", "title=x"];
  for (let sample = 0; sample < 200; sample++) {
    let info = "js ";
    for (let i = 0; i < Math.floor(random() * 12); i++) info += PIECES[Math.floor(random() * PIECES.length)];
    let body = "";
    for (let i = 0; i < Math.floor(random() * 6); i++) body += `${["<b>", "+x", "-y", "", "a & b", "</span>"][Math.floor(random() * 6)]}\n`;
    const blocks = [{ type: "code_block", lang: random() < 0.2 ? '"><x' : "js", meta: info, value: body }];
    let out;
    assert.doesNotThrow(() => { out = E.renderDocument(blocks, { ...PLAIN, codeFrames: true }); }, info);
    assert.deepStrictEqual(out.diagnostics, [], info);
    assert.doesNotMatch(out.html, /<script>|<b>|<x|<\/span><\/span>/, `${info}\n${out.html}`);
  }
});
