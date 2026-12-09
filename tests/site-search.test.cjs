"use strict";

// M12: the search index — one entry per section, plain text — and the script beside it.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const S = loadMarkengine("site/index.ts");

async function built(files) {
  const root = mkdtempSync(join(tmpdir(), "markengine-search-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  await S.build(root);
  return root;
}

test("search: one entry per section with its URL and plain text", async () => {
  const root = await built({
    "docs/index.md": "# Home\n\nWelcome **here** & there.\n\n## Install it {#setup}\n\nRun `npm i`.\n\n### Deeper\n\nMore.",
    "docs/hidden.md": "---\nsearch: false\n---\n# Hidden",
  });
  const index = JSON.parse(readFileSync(join(root, "build/assets/search-index.json"), "utf8"));
  assert.deepStrictEqual(index, [
    { t: "Home", h: "", u: "/", x: "Welcome here & there." },
    { t: "Home", h: "Install it", u: "/#setup", x: "Run npm i ." },
    { t: "Home", h: "Deeper", u: "/#deeper", x: "More." },
  ]);
  const html = readFileSync(join(root, "build/index.html"), "utf8");
  assert.match(html, /<div class="me-search" role="search" data-index="\/assets\/search-index.json" data-empty="No results" hidden>/);
  assert.match(readFileSync(join(root, "build/assets/markengine.js"), "utf8"), /me-search/);
});

test("search: off in the config, no index and no box", async () => {
  const root = await built({ "markengine.config.mjs": "export default { search: false };", "docs/index.md": "# Home" });
  assert.ok(!existsSync(join(root, "build/assets/search-index.json")));
  assert.ok(!readFileSync(join(root, "build/index.html"), "utf8").includes("me-search"));
});
