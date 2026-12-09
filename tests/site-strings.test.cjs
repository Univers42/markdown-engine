"use strict";

// M16: the interface's words in another language, and raw tags in <head>.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const S = loadMarkengine("site/index.ts");

async function built(files) {
  const root = mkdtempSync(join(tmpdir(), "markengine-strings-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  await S.build(root);
  return (path) => readFileSync(join(root, "build", path), "utf8");
}

const pages = {
  "docs/index.md": "---\ntags: [historia]\n---\n# Inicio\n\n## Uno\n\n## Dos",
  "docs/otra.md": "# Otra",
};

test("strings: a partial override changes those words and keeps the English rest", async () => {
  const read = await built({
    ...pages,
    "markengine.config.mjs": `export default { lang: "es", strings: { onThisPage: "En esta página", next: "Siguiente", copy: "Copiar", notFoundTitle: "Página no encontrada" } };`,
  });
  const home = read("index.html");
  assert.match(home, /<p class="me-toc-title">En esta página<\/p>/);
  assert.match(home, /<span>Siguiente<\/span>/);
  assert.match(home, /aria-label="Search the site"/);
  assert.match(home, /data-me-strings="\{&quot;copy&quot;:&quot;Copiar&quot;/);
  assert.match(read("404.html"), /<h1>Página no encontrada<\/h1>/);
  assert.strictEqual(read("404.html").match(/<h1/g).length, 1);
});

test("strings: English by default; headTags land at the end of <head>, unescaped", async () => {
  const read = await built({
    ...pages,
    "markengine.config.mjs": `export default { headTags: ['<link rel="preconnect" href="https://fonts.example">'] };`,
  });
  const home = read("index.html");
  assert.match(home, /<p class="me-toc-title">On this page<\/p>/);
  assert.match(home, /<link rel="preconnect" href="https:\/\/fonts.example">\n<\/head>/);
  assert.match(read("tags/index.html"), /<h1[^>]*>Tags<\/h1>/);
});
