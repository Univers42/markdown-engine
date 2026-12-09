"use strict";

// M5: mapBlocks, unique heading ids, the table of contents, heading anchors and the footnote section.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { createRandom } = require("./support/seededRandom.cjs");

const E = loadMarkengine("index.ts");
const PLAIN = { blockState: false };
const html = (source, options) => E.renderHtml(E.parse(source), { ...PLAIN, ...options });
const ids = (blocks) => E.collectHeadings(blocks).map((heading) => heading.id);

test("mapBlocks: replaces and removes at any depth, shares what did not change, never mutates", () => {
  const blocks = E.parse("# A\n\n> # B\n>\n> text\n\n- item\n\n  # C\n\nlast");
  const frozen = JSON.stringify(blocks);
  const same = E.mapBlocks(blocks, (node) => node);
  assert.strictEqual(same, blocks);
  const out = E.mapBlocks(blocks, (node) => {
    if (node.type === "heading") return { ...node, id: `x-${node.id}` };
    return node.type === "paragraph" && node.children[0]?.value === "last" ? null : node;
  });
  assert.strictEqual(JSON.stringify(blocks), frozen);
  assert.deepStrictEqual(ids(out), ["x-a", "x-b", "x-c"]);
  assert.strictEqual(out.length, blocks.length - 1);
  const partial = E.mapBlocks(blocks, (node) => (node.type === "heading" && node.id === "a" ? { ...node, id: "z" } : node));
  assert.strictEqual(partial[1], blocks[1]);
  assert.notStrictEqual(partial[0], blocks[0]);
});

test("mapBlocks: input that is not a tree, and a callback that returns rubbish, cost nothing", () => {
  assert.deepStrictEqual(E.mapBlocks(null, (node) => node), []);
  assert.deepStrictEqual(E.mapBlocks("x", (node) => node), []);
  const blocks = E.parse("one\n\ntwo");
  assert.deepStrictEqual(E.mapBlocks(blocks, () => undefined), []);
  assert.deepStrictEqual(E.mapBlocks(blocks, () => 42), []);
});

test("uniqueHeadingIds: suffixes collisions, names the nameless, never produces a duplicate", () => {
  const unique = E.uniqueHeadingIds();
  assert.deepStrictEqual(ids(unique(E.parse("# Intro\n\n## Intro\n\n> ### Intro\n\n# Other"))), ["intro", "intro-1", "intro-2", "other"]);
  assert.deepStrictEqual(ids(unique(E.parse("# a\n\n# a\n\n# a-1\n\n# a"))), ["a", "a-1", "a-1-1", "a-2"]);
  assert.deepStrictEqual(ids(unique(E.parse("# !!!\n\n# ???\n\n# section"))), ["section", "section-1", "section-2"]);
  const once = E.parse("# One\n\n# Two");
  assert.strictEqual(unique(once), once);
  assert.deepStrictEqual(ids(unique(unique(E.parse("# a\n\n# a")))), ["a", "a-1"]);
});

test("uniqueHeadingIds: 10 000 identical headings stay linear", () => {
  const blocks = E.parse("# same\n\n".repeat(10000));
  const start = process.hrtime.bigint();
  const out = ids(E.uniqueHeadingIds()(blocks));
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.strictEqual(new Set(out).size, 10000);
  assert.strictEqual(out[9999], "same-9999");
  assert.ok(ms < 1000, `${ms.toFixed(0)} ms`);
});

test("tableOfContents: [[toc]] and [toc] become a nested list of links to the headings in range", () => {
  const source = "# Title\n\n[[toc]]\n\n## Install\n\n### With npm\n\n### With `pnpm` & co\n\n#### Deep\n\n## Use\n";
  const out = html(source, { transform: [E.tableOfContents()] });
  assert.match(out, /^<h1 id="title">Title<\/h1>\n<div class="md-container md-container-toc">\n<ul>\n<li><p><a href="#install">Install<\/a><\/p>\n<ul>\n<li><p><a href="#with-npm">With npm<\/a><\/p><\/li>\n<li><p><a href="#with-pnpm-co">With pnpm &amp; co<\/a><\/p><\/li>\n<\/ul><\/li>\n<li><p><a href="#use">Use<\/a><\/p><\/li>\n<\/ul>\n<\/div>\n<h2 id="install">/);
  assert.doesNotMatch(out, /\[\[toc\]\]|#deep|#title/);
  assert.match(html("[TOC]\n\n## A", { transform: [E.tableOfContents()] }), /^<div class="md-container md-container-toc">\n<ul>\n<li><p><a href="#a">A<\/a><\/p><\/li>\n<\/ul>\n<\/div>/);
  assert.match(html("> [toc]\n\n# One\n\n#### Four", { transform: [E.tableOfContents({ minLevel: 1, maxLevel: 6 })] }), /<blockquote>\n<div class="md-container md-container-toc">[\s\S]*#one[\s\S]*<ul>\n<li><p><a href="#four">/);
});

test("tableOfContents: a marker with nothing to list is removed; text around a marker keeps it literal", () => {
  assert.strictEqual(html("[[toc]]\n\ntext", { transform: [E.tableOfContents()] }), "<p>text</p>");
  assert.strictEqual(html("see [[toc]] here\n\n## A", { transform: [E.tableOfContents()] }), '<p>see [[toc]] here</p>\n<h2 id="a">A</h2>');
  assert.strictEqual(html("## A\n\ntext", { transform: [E.tableOfContents()] }), html("## A\n\ntext"));
  for (const bad of [{ minLevel: 9, maxLevel: -1 }, { minLevel: "x" }, null, 7]) {
    assert.doesNotThrow(() => html("[[toc]]\n\n## A", { transform: [E.tableOfContents(bad)] }));
  }
});

test("tableOfContents: runs after uniqueHeadingIds, and hostile heading text stays escaped", () => {
  const out = html('[[toc]]\n\n## A\n\n## A\n\n## <img src=x onerror=alert(1)> "q"', { transform: [E.uniqueHeadingIds(), E.tableOfContents()] });
  assert.match(out, /<a href="#a">A<\/a>[\s\S]*<a href="#a-1">A<\/a>/);
  assert.match(out, /<h2 id="a">A<\/h2>\n<h2 id="a-1">A<\/h2>/);
  assert.doesNotMatch(out.split("</div>")[0], /<img|onerror=alert\(1\)>/);
});

test("headingAnchors: a permalink after the text of each heading that has an id", () => {
  const out = html('# Hello *you*\n\n## <b>"x"</b>', { headingAnchors: true });
  assert.match(out, /^<h1 id="hello-you">Hello <em[^>]*>you<\/em><a class="md-heading-anchor" href="#hello-you" aria-label="Permalink: Hello you">#<\/a><\/h1>\n/);
  assert.match(out, /aria-label="Permalink: &quot;x&quot;"/);
  assert.strictEqual(E.renderHtml([{ type: "heading", level: 2, children: [{ type: "text", value: "t" }] }], { ...PLAIN, headingAnchors: true }), "<h2>t</h2>");
  assert.strictEqual(html("# T", { headingAnchors: false }), html("# T"));
  assert.match(html("# T", { headingAnchors: true, classPrefix: "doc" }), /class="doc-heading-anchor"/);
});

test('footnotes: "section" gathers definitions at the end, numbered in order of first reference', () => {
  const source = "First[^b] second[^a] again[^b].\n\n[^a]: Note A\n\n[^b]: Note B\n\nAfter.";
  const out = html(source, { footnotes: "section" });
  assert.strictEqual(out, [
    '<p>First<sup class="md-footnote-ref"><a id="fnref-1" href="#fn-b" role="doc-noteref">[1]</a></sup> second<sup class="md-footnote-ref"><a id="fnref-2" href="#fn-a" role="doc-noteref">[2]</a></sup> again<sup class="md-footnote-ref"><a id="fnref-1-2" href="#fn-b" role="doc-noteref">[1]</a></sup>.</p>',
    "<p>After.</p>",
    '<section class="md-footnotes" role="doc-endnotes" aria-label="Footnotes">',
    "<ol>",
    '<li id="fn-b">',
    "<p>Note B</p>",
    '<a href="#fnref-1" class="md-footnote-backref" role="doc-backlink" aria-label="Back to reference 1">\u21A9</a> <a href="#fnref-1-2" class="md-footnote-backref" role="doc-backlink" aria-label="Back to reference 1-2">\u21A9</a>',
    "</li>",
    '<li id="fn-a">',
    "<p>Note A</p>",
    '<a href="#fnref-2" class="md-footnote-backref" role="doc-backlink" aria-label="Back to reference 2">\u21A9</a>',
    "</li>",
    "</ol>",
    "</section>",
  ].join("\n"));
});

test("footnotes: nested references, unreferenced and undefined notes, duplicates, and no notes at all", () => {
  const chained = html("See[^a].\n\n[^a]: A, see[^b]\n\n[^b]: B\n\n[^c]: never referenced", { footnotes: "section" });
  assert.match(chained, /<li id="fn-a">\n<p>A, see<sup class="md-footnote-ref"><a id="fnref-2" href="#fn-b"/);
  assert.match(chained, /<li id="fn-b">\n<p>B<\/p>\n<a href="#fnref-2"/);
  assert.match(chained, /<li id="fn-c">\n<p>never referenced<\/p>\n<\/li>\n<\/ol>/);
  assert.strictEqual(html("x[^nope]", { footnotes: "section" }), "<p>x<sup>[nope]</sup></p>");
  assert.strictEqual(html("just text", { footnotes: "section" }), "<p>just text</p>");
  const duplicate = html("x[^a]\n\n[^a]: first\n\n[^a]: second", { footnotes: "section" });
  assert.match(duplicate, /<div id="fn-a" class="md-footnote">\n<sup>a<\/sup>\n<p>second<\/p>/);
  assert.match(duplicate, /<li id="fn-a">\n<p>first<\/p>/);
  assert.strictEqual(html("x[^a]\n\n[^a]: n", { footnotes: "other" }), html("x[^a]\n\n[^a]: n"));
  const wrapped = html("x[^a]\n\n[^a]: n", { footnotes: "section", wrapperClass: "w" });
  assert.match(wrapped, /<\/section>\n<\/article>$/);
});

test("footnotes: a hostile label is escaped in every attribute, and renderDocument reports nothing new", () => {
  const blocks = [
    { type: "paragraph", children: [{ type: "footnote_ref", label: '"><script>' }] },
    { type: "footnote_def", label: '"><script>', children: [{ type: "paragraph", children: [{ type: "text", value: "n" }] }] },
  ];
  const out = E.renderDocument(blocks, { ...PLAIN, footnotes: "section" });
  assert.doesNotMatch(out.html, /<script>/);
  assert.match(out.html, /href="#fn-&quot;&gt;&lt;script&gt;"/);
  assert.deepStrictEqual(out.diagnostics, []);
});

test("fuzz: every M5 feature together on 200 documents never throws and keeps ids unique", () => {
  const random = createRandom(0x70c5);
  const FRAGMENTS = ["# A", "## A", "### B *c*", "#### D", "[[toc]]", "[toc]", "text[^1] more[^2][^1]", "[^1]: one[^2]", "[^2]: two", "[^3]: three",
    "> ## A\n>\n> [^1]: quoted", "- item[^3]\n\n  ## A", ":::box\n[[toc]]\n:::", "# ", "###### <b>x</b>"];
  for (let sample = 0; sample < 200; sample++) {
    const parts = [];
    for (let i = 0; i < 1 + Math.floor(random() * 10); i++) parts.push(FRAGMENTS[Math.floor(random() * FRAGMENTS.length)]);
    const source = parts.join("\n\n");
    let out;
    assert.doesNotThrow(() => {
      out = E.renderDocument(E.parseDocument(source).blocks, { ...PLAIN, headingAnchors: true, footnotes: "section", transform: [E.uniqueHeadingIds(), E.tableOfContents({ minLevel: 1, maxLevel: 6 })] });
    }, `sample ${sample}: ${JSON.stringify(source)}`);
    assert.deepStrictEqual(out.diagnostics.filter((d) => d.code === "render-error"), [], JSON.stringify(source));
    const headingIds = out.headings.map((heading) => heading.id);
    assert.strictEqual(new Set(headingIds).size, headingIds.length, `sample ${sample}: ${headingIds}`);
    const refIds = [...out.html.matchAll(/ id="(fnref-[^"]*)"/g)].map((match) => match[1]);
    assert.strictEqual(new Set(refIds).size, refIds.length, `sample ${sample}: ${refIds}`);
    for (const [, target] of out.html.matchAll(/class="md-footnote-backref"[^>]*|href="#(fnref-[^"]*)"/g)) {
      if (target) assert.ok(refIds.includes(target), `sample ${sample}: back-link to ${target}`);
    }
  }
});
