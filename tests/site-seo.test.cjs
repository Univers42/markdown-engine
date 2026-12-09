"use strict";

// M14: hashed assets, the files search engines read, the 404 page, and the
// size budget of the browser script.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { gzipSync } = require("node:zlib");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const S = loadMarkengine("site/index.ts");

async function built(files) {
  const root = mkdtempSync(join(tmpdir(), "markengine-seo-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  await S.build(root);
  return (path) => readFileSync(join(root, "build", path), "utf8");
}

test("seo: canonical and Open Graph tags, sitemap, robots, 404", async () => {
  const read = await built({
    "markengine.config.mjs": `export default { url: "https://example.org/", baseUrl: "/docs/" };`,
    "docs/index.md": "---\ndescription: The start.\nimage: /img/card.png\n---\n# Home",
    "docs/secret.md": "---\nnoindex: true\n---\n# Secret",
  });
  const home = read("index.html");
  assert.match(home, /<link rel="canonical" href="https:\/\/example.org\/docs\/">/);
  assert.match(home, /<meta property="og:image" content="https:\/\/example.org\/docs\/img\/card.png">/);
  assert.match(home, /<meta property="og:description" content="The start.">/);
  assert.match(read("secret/index.html"), /<meta name="robots" content="noindex">/);
  assert.strictEqual(read("sitemap.xml").match(/<loc>/g).length, 1);
  assert.match(read("sitemap.xml"), /<loc>https:\/\/example.org\/docs\/<\/loc>/);
  assert.match(read("robots.txt"), /Sitemap: https:\/\/example.org\/docs\/sitemap.xml/);
  const notFound = read("404.html");
  assert.match(notFound, /<h1>Page not found<\/h1>/);
  assert.match(notFound, /href="\/docs\/assets\/markengine\.[0-9a-f]{8}\.css"/);
});

test("seo: assets carry their content hash; no url, no sitemap", async () => {
  const root = mkdtempSync(join(tmpdir(), "markengine-seo-"));
  mkdirSync(join(root, "docs"));
  writeFileSync(join(root, "docs", "index.md"), "# Home");
  await S.build(root);
  const assets = readdirSync(join(root, "build", "assets")).sort();
  assert.deepStrictEqual(assets.map((name) => name.replace(/\.[0-9a-f]{8}\./, ".#.")).sort(), ["markengine.#.css", "markengine.#.js", "search-index.#.json"]);
  const html = readFileSync(join(root, "build", "index.html"), "utf8");
  for (const name of assets) assert.ok(html.includes(`/assets/${name}`), name);
  assert.deepStrictEqual(readdirSync(join(root, "build")).sort(), ["404.html", "assets", "index.html"]);
});

test("seo: the browser script stays under 10 KB gzipped", () => {
  const size = gzipSync(readFileSync(join(__dirname, "..", "site", "client.mjs"))).length;
  assert.ok(size <= 10 * 1024, `site/client.mjs is ${size} bytes gzipped`);
});
