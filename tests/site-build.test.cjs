"use strict";

// M9: the site generator's core — front matter, routes and `build`.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const S = loadMarkengine("site/index.ts");

function siteWith(files) {
  const root = mkdtempSync(join(tmpdir(), "markengine-site-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

test("front matter: scalars, quoted strings, both list forms", () => {
  assert.deepStrictEqual(
    S.parseFrontMatter("title: A: B\nsidebar_position: 3\ndraft: false\nslug: '/x'\ntags: [a, b]\nkeywords:\n  - one\n  - \"two\"\n# note"),
    { title: "A: B", sidebar_position: 3, draft: false, slug: "/x", tags: ["a", "b"], keywords: ["one", "two"] },
  );
  assert.throws(() => S.parseFrontMatter("title: x\n  nested"), /line 2/);
});

test("routes: folder indexes, clean URLs, slug overrides", () => {
  assert.strictEqual(S.routeOf("index.md"), "/");
  assert.strictEqual(S.routeOf("guide/README.md"), "/guide/");
  assert.strictEqual(S.routeOf("guide/intro.omd"), "/guide/intro/");
  assert.strictEqual(S.routeOf("guide/intro.md", "/start"), "/start/");
  assert.strictEqual(S.routeOf("guide/intro.md", "first"), "/guide/first/");
});

test("build: pages, titles, drafts, assets and a bad page that does not stop the site", async () => {
  const root = siteWith({
    "markengine.config.mjs": 'export default { title: "Docs", baseUrl: "sub" };',
    "docs/index.md": "# Welcome\n\nHello.",
    "docs/guide/intro.md": "---\ntitle: Intro <1>\ndescription: First steps\n---\n\nNo heading here.",
    "docs/guide/draft.md": "---\ndraft: true\n---\n\n# Hidden",
    "docs/guide/bad.md": "---\ntitle: x\n  nested\n---\n\n# Bad",
    "docs/_partial.md": "# Skipped",
    "static/logo.txt": "logo",
  });
  const result = await S.build(root);
  assert.deepStrictEqual(result.pages.map((page) => page.route), ["/guide/bad/", "/guide/intro/", "/"]);
  const intro = readFileSync(join(root, "build/guide/intro/index.html"), "utf8");
  assert.match(intro, /<title>Intro &lt;1&gt; \| Docs<\/title>/);
  assert.match(intro, /<meta name="description" content="First steps">/);
  assert.match(intro, /<h1 class="me-title">Intro &lt;1&gt;<\/h1>/);
  assert.match(intro, /href="\/sub\/assets\/markengine\.[0-9a-f]{8}\.css"/);
  const home = readFileSync(join(root, "build/index.html"), "utf8");
  assert.match(home, /<title>Docs<\/title>/);
  assert.ok(!home.includes("me-title"));
  assert.ok(existsSync(join(root, "build/logo.txt")));
  assert.ok(!existsSync(join(root, "build/guide/draft/index.html")));
  assert.match(readFileSync(join(root, "build/assets", readdirSync(join(root, "build/assets")).find((file) => file.endsWith(".css"))), "utf8"), /me-header/);
  assert.deepStrictEqual(result.diagnostics.map((d) => [d.file, d.severity]), [["guide/bad.md", "error"]]);
});

test("build: two pages with one URL keep the first and report the second", async () => {
  const root = siteWith({ "docs/a.md": "# A", "docs/b.md": "---\nslug: /a\n---\n# B" });
  const result = await S.build(root);
  assert.strictEqual(result.pages.length, 1);
  assert.match(result.diagnostics[0].message, /already the URL of a\.md/);
});
