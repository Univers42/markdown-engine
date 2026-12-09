"use strict";

// Spec 2026-12-09 §5.1: parseDocument accepts anything, never throws, and
// says what went wrong instead of returning an unexplained empty page.
const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");

test("parseDocument: a plain string gives parse()'s blocks and no diagnostics", () => {
  const source = "# Title\n\nSome *text*.\n\n- a\n- b\n";
  assert.deepStrictEqual(E.parseDocument(source), { blocks: E.parse(source), diagnostics: [] });
});

test("parseDocument: CRLF, lone CR and a BOM parse like the LF document", () => {
  const lf = "# Title\n\npara one\nline two\n\n| a |\n|---|\n| 1 |\n";
  const expected = E.parse(lf);
  assert.deepStrictEqual(E.parseDocument(lf.replaceAll("\n", "\r\n")).blocks, expected);
  assert.deepStrictEqual(E.parseDocument(lf.replaceAll("\n", "\r")).blocks, expected);
  assert.deepStrictEqual(E.parseDocument(`\uFEFF${lf}`).blocks, expected);
});

test("parseDocument: non-strings never throw", () => {
  for (const value of [undefined, null, 0, 42, true, {}, [], ["# a"], Symbol("s"), () => 1, 10n]) {
    const result = E.parseDocument(value);
    assert.ok(Array.isArray(result.blocks));
    assert.deepStrictEqual(result.diagnostics, []);
  }
  assert.deepStrictEqual(E.parseDocument(undefined).blocks, []);
});

test("parseDocument: input that cannot be read is an empty document plus internal-error", () => {
  const hostile = { toString() { throw new Error("boom"); } };
  const result = E.parseDocument(hostile);
  assert.deepStrictEqual(result.blocks, []);
  assert.strictEqual(result.diagnostics.length, 1);
  assert.strictEqual(result.diagnostics[0].code, "internal-error");
  assert.strictEqual(result.diagnostics[0].severity, "error");
  assert.match(result.diagnostics[0].message, /boom/);
  assert.doesNotThrow(() => E.parseDocument(Object.create(null)));
});

test("parseDocument: a failure while parsing keeps the source as text", () => {
  const options = { get htmlSubset() { throw new Error("kaput"); } };
  const result = E.parseDocument("# kept <b>\r\nsecond", options);
  assert.deepStrictEqual(result.blocks, [
    { type: "paragraph", children: [{ type: "text", value: "# kept <b>\nsecond" }] },
  ]);
  assert.strictEqual(result.diagnostics[0].code, "internal-error");
  assert.match(result.diagnostics[0].message, /kaput/);
  assert.deepStrictEqual(E.parseDocument("", options).blocks, []);
});

test("parseDocument: an oversize htmlSubset input is parsed without the subset and reported", () => {
  const big = `${"<b>word</b> text\n\n".repeat(13000)}`;
  assert.ok(Buffer.byteLength(big) > 200 * 1024);
  assert.deepStrictEqual(E.parse(big, { htmlSubset: true }), []);
  const result = E.parseDocument(big, { htmlSubset: true });
  assert.deepStrictEqual(result.blocks, E.parse(big));
  assert.ok(result.blocks.length > 0);
  assert.strictEqual(result.diagnostics.length, 1);
  assert.strictEqual(result.diagnostics[0].code, "input-too-large");
  assert.strictEqual(result.diagnostics[0].severity, "warning");
  assert.strictEqual(E.parseDocument(big).diagnostics.length, 0);
});
