"use strict";

// M11: every link and anchor checked; `.md` links and files beside a page rewritten.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const S = loadMarkengine("site/index.ts");

function siteWith(files) {
  const root = mkdtempSync(join(tmpdir(), "markengine-links-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

const FILES = {
  "markengine.config.mjs": 'export default { baseUrl: "/b/" };',
  "docs/index.md": "# Home\n\n[guide](guide/intro.md#setup) [up](/guide/intro/) [self](#home) [ext](https://x.org)",
  "docs/guide/intro.md": "# Intro\n\n## Setup\n\n![pic](./pic.png)\n\n[logo](/logo.svg)",
  "docs/guide/pic.png": "png",
  "static/logo.svg": "<svg/>",
};

test("links: good links pass and are pointed at their pages and files", async () => {
  const root = siteWith(FILES);
  const result = await S.build(root);
  assert.deepStrictEqual(result.diagnostics, []);
  const home = readFileSync(join(root, "build/index.html"), "utf8");
  assert.match(home, /href="\/b\/guide\/intro\/#setup">guide<\/a>/);
  assert.match(readFileSync(join(root, "build/guide/intro/index.html"), "utf8"), /src="\/b\/guide\/pic.png"/);
  assert.ok(existsSync(join(root, "build/guide/pic.png")));
});

test("links: broken pages, files and anchors are errors with file and line", async () => {
  const root = siteWith({
    "docs/index.md": "# Home\n\n[a](missing.md)\n\n[b](/nowhere/)\n\n[c](#nope)\n\n[d](other.md#gone)\n\n![e](img/none.png)",
    "docs/other.md": "# Other",
  });
  const result = await S.build(root, {}, { write: false });
  assert.deepStrictEqual(
    result.diagnostics.map((d) => [d.file, d.line, d.code]),
    [["index.md", 3, "broken-link"], ["index.md", 5, "broken-link"], ["index.md", 7, "broken-link"], ["index.md", 9, "broken-link"], ["index.md", 11, "broken-link"]],
  );
  assert.match(result.diagnostics[3].message, /#gone .* other\.md/);
  assert.ok(!existsSync(join(root, "build")), "check mode writes nothing");
});

test("links: a Markdown file name is a relative link, not a bare domain", () => {
  const E = loadMarkengine("index.ts");
  const html = E.renderHtml(E.parse("[a](intro.md) [b](guide.markdown#setup) [c](example.com) [d](notes.md.example.org)"), { blockState: false });
  assert.match(html, /href="intro.md"/);
  assert.match(html, /href="guide.markdown#setup"/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.match(html, /href="https:\/\/notes.md.example.org"/);
});
