"use strict";

// M10: sidebar, breadcrumbs, page contents, previous/next and Docusaurus fields.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const S = loadMarkengine("site/index.ts");

async function built(files) {
  const root = mkdtempSync(join(tmpdir(), "markengine-nav-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  const result = await S.build(root);
  return { result, html: (route) => readFileSync(join(root, "build", route, "index.html"), "utf8") };
}

const DOCS = {
  "markengine.config.mjs": 'export default { title: "Docs", editUrl: "https://example.org/edit/" };',
  "docs/index.md": "# Home",
  "docs/02-guide/_category_.json": '{ "label": "The guide", "position": 1 }',
  "docs/02-guide/index.md": "# Guide",
  "docs/02-guide/02-advanced.md": "# Advanced\n\n## One\n\n### Two\n\n## Three",
  "docs/02-guide/01-basics.md": "---\nsidebar_label: Basics first\ntags: [start, Easy Things]\n---\n\n# Basics",
  "docs/zeta.md": "---\nsidebar_position: 0\n---\n\n# Zeta",
};

test("nav: routes drop number prefixes, the sidebar sorts by position", async () => {
  const { result } = await built(DOCS);
  assert.deepStrictEqual(result.pages.map((p) => p.route).sort(), ["/", "/guide/", "/guide/advanced/", "/guide/basics/", "/zeta/"]);
  const labels = (items) => items.map((i) => (i.children ? [i.label, labels(i.children)] : i.label));
  assert.deepStrictEqual(labels(result.site.sidebar), ["Home", "Zeta", ["The guide", ["Basics first", "Advanced"]]]);
  assert.deepStrictEqual(result.site.order.map((p) => p.route), ["/", "/zeta/", "/guide/", "/guide/basics/", "/guide/advanced/"]);
});

test("nav: the page carries its sidebar, trail, contents and neighbours", async () => {
  const { html } = await built(DOCS);
  const page = html("guide/advanced");
  assert.match(page, /<details open><summary><a href="\/guide\/">The guide<\/a><\/summary>/);
  assert.match(page, /<a href="\/guide\/advanced\/" aria-current="page">Advanced<\/a>/);
  assert.match(page, /<nav class="me-breadcrumbs" aria-label="Breadcrumbs"><ol><li><a href="\/guide\/">The guide<\/a><\/li><li aria-current="page">Advanced<\/li><\/ol><\/nav>/);
  assert.match(page, /<li class="me-toc-2"><a href="#one">One<\/a><\/li><li class="me-toc-3"><a href="#two">Two<\/a><\/li>/);
  assert.match(page, /rel="prev" href="\/guide\/basics\/"><span>Previous<\/span>Basics first/);
  assert.ok(!page.includes(`rel="next"`), "the last page in the sidebar has no next");
  assert.match(page, /href="https:\/\/example.org\/edit\/02-guide\/02-advanced.md">Edit this page/);
});

test("nav: tags link to generated tag pages", async () => {
  const { html } = await built(DOCS);
  assert.match(html("guide/basics"), /<a href="\/tags\/easy-things\/">Easy Things<\/a>/);
  assert.match(html("tags/easy-things"), /<a href="\/guide\/basics\/">Basics<\/a>/);
  assert.match(html("tags"), /start \(1\)/);
});

test("nav: a one-page site has no sidebar, menu or pager", async () => {
  const { html } = await built({ "docs/index.md": "# Only\n\n## A\n\n## B" });
  const page = html("");
  assert.ok(!page.includes("me-sidebar") && !page.includes("me-menu") && !page.includes("me-pager"));
  assert.match(page, /me-toc/);
});

test("nav: labels with numbers sort as numbers", async () => {
  const { result } = await built({ "docs/p10.md": "# Page 10", "docs/p2.md": "# Page 2", "docs/p1.md": "# Page 1" });
  assert.deepStrictEqual(result.site.sidebar.map((item) => item.label), ["Page 1", "Page 2", "Page 10"]);
});
