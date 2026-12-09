"use strict";

// Spec 2026-12-09 §5.3 (plan M2 Task 2): lintBlocks walks a parsed tree once
// and reports, sorted by line, the problems visible in it. Inline problems
// carry the line of the block that holds them.
const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { assertLinearGrowth } = require("./support/linearity.cjs");

const E = loadMarkengine("index.ts");
const { lintBlocks } = loadMarkengine("markdown/lint.ts");

const lint = (source) => lintBlocks(E.parse(source, { positions: true }));
const codesAndLines = (source) => lint(source).map((d) => [d.code, d.line]);

test("lint: a clean document gives no diagnostics", () => {
  const source = "# A\n\n## B\n\nText[^1] and [a link](https://x.y) ![img](pic.png).\n\n[^1]: note\n\n| a | b |\n|---|---|\n| 1 | 2 |\n";
  assert.deepStrictEqual(lint(source), []);
});

test("lint: duplicate-heading-id on the later heading, with an explicit-id hint", () => {
  assert.deepStrictEqual(lint("# Setup\n\ntext\n\n## Setup\n"), [{
    code: "duplicate-heading-id",
    severity: "warning",
    message: 'This heading id "setup" is already used on line 1.',
    line: 5,
    hint: "Give one of them an explicit id: ## Setup {#setup-2}",
  }]);
  assert.deepStrictEqual(lint("# Setup\n\n## Setup {#setup-2}\n"), []);
});

test("lint: undefined-footnote and unused-footnote", () => {
  assert.deepStrictEqual(codesAndLines("Text[^x].\n"), [["undefined-footnote", 1]]);
  assert.deepStrictEqual(codesAndLines("Text.\n\n[^x]: note\n"), [["unused-footnote", 3]]);
  assert.deepStrictEqual(codesAndLines("Text[^x].\n\n[^x]: note\n"), []);
  const [undefinedRef] = lint("Text[^x].\n");
  assert.strictEqual(undefinedRef.severity, "warning");
  assert.match(undefinedRef.message, /"x"/);
});

test("lint: table-row-width on the row that differs from the head", () => {
  assert.deepStrictEqual(lint("| a | b |\n|---|---|\n| 1 |\n| 1 | 2 |\n"), [{
    code: "table-row-width",
    severity: "warning",
    message: "This table row has 1 cell; the header has 2.",
    line: 3,
  }]);
  assert.deepStrictEqual(lint("| a | b |\n|---|---|\n| 1 | 2 |\n"), []);
});

test("lint: dropped-attribute names the reasons", () => {
  const [diagnostic, ...rest] = lint("text\n\n:::note {a=1 a=2}\nx\n:::\n");
  assert.deepStrictEqual(rest, []);
  assert.strictEqual(diagnostic.code, "dropped-attribute");
  assert.strictEqual(diagnostic.line, 3);
  assert.match(diagnostic.message, /duplicate/);
  assert.deepStrictEqual(lint(":::note {a=1 b=2}\nx\n:::\n"), []);
});

test("lint: empty-link for an empty href or no visible text", () => {
  assert.deepStrictEqual(codesAndLines("[text]()\n\n[](https://x.y)\n\n[ ](https://x.y)\n"), [
    ["empty-link", 1],
    ["empty-link", 3],
    ["empty-link", 5],
  ]);
  assert.deepStrictEqual(lint("[t](https://x.y) [![img](a.png)](https://x.y) [`c`](https://x.y)\n"), []);
});

test("lint: unsafe-url for a link href or image src that sanitizeUrl rejects", () => {
  assert.deepStrictEqual(codesAndLines("[x](javascript:alert(1))\n\n![a](javascript:x)\n"), [
    ["unsafe-url", 1],
    ["unsafe-url", 3],
  ]);
  assert.deepStrictEqual(lint("[x](https://a.b) [m](mailto:a@b.c) ![a](rel/pic.png)\n"), []);
});

test("lint: inline problems in nested blocks report their own block's line, sorted by line", () => {
  const source = "# T\n\n- item\n\n  > see [](https://x.y)\n\n| a |\n|---|\n| 1 | 2 |\n\n# T\n";
  assert.deepStrictEqual(codesAndLines(source), [
    ["empty-link", 5],
    ["table-row-width", 9],
    ["duplicate-heading-id", 11],
  ]);
});

test("lint: without positions the diagnostics carry no line", () => {
  const [diagnostic] = lintBlocks(E.parse("# A\n\n# A\n"));
  assert.strictEqual(diagnostic.code, "duplicate-heading-id");
  assert.strictEqual("line" in diagnostic, false);
});

test("lint: 5,000 duplicate headings and 5,000 undefined footnotes stay linear", () => {
  const headings = E.parse("# Same\n\n".repeat(5000), { positions: true });
  assert.strictEqual(lintBlocks(headings).length, 4999);
  const footnotes = E.parse("See[^a].\n\n".repeat(5000), { positions: true });
  assert.strictEqual(lintBlocks(footnotes).length, 5000);
  assertLinearGrowth("duplicate headings", lintBlocks,
    (bytes) => E.parse("# Same\n\n".repeat(bytes / 8), { positions: true }));
  assertLinearGrowth("undefined footnotes", lintBlocks,
    (bytes) => E.parse("See[^a].\n\n".repeat(bytes / 10), { positions: true }));
});
