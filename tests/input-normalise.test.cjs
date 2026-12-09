"use strict";

// Spec 2026-12-09 §5.1: parse() tolerates a non-string without changing what a
// string produces; the full normalising lives in normalizeMarkdownInput.
const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");
const I = loadMarkengine("markdown/input.ts");

test("parse: null and undefined are an empty document", () => {
  assert.deepStrictEqual(E.parse(undefined), []);
  assert.deepStrictEqual(E.parse(null), []);
});

test("parse: any other non-string is parsed as its string form", () => {
  assert.deepStrictEqual(E.parse(42), E.parse("42"));
  assert.deepStrictEqual(E.parse(42), [
    { type: "paragraph", children: [{ type: "text", value: "42" }] },
  ]);
  assert.deepStrictEqual(E.parse(["# a"]), E.parse("# a"));
});

test("parse: a CRLF string is not normalised (output pinned as it was before)", () => {
  assert.deepStrictEqual(E.parse("# a\r\n\r\ntext\r\n"), [
    { type: "heading", level: 1, children: [{ type: "text", value: "a" }], id: "a" },
    { type: "paragraph", children: [{ type: "text", value: "text" }] },
  ]);
  assert.deepStrictEqual(E.parse("a\r\nb"), [
    { type: "paragraph", children: [{ type: "text", value: "a" }, { type: "text", value: " b" }] },
  ]);
});

test("coerceMarkdownInput: strings pass through untouched", () => {
  assert.strictEqual(I.coerceMarkdownInput("\uFEFFa\r\n\0"), "\uFEFFa\r\n\0");
  assert.strictEqual(I.coerceMarkdownInput(undefined), "");
  assert.strictEqual(I.coerceMarkdownInput(null), "");
  assert.strictEqual(I.coerceMarkdownInput(0), "0");
  assert.strictEqual(I.coerceMarkdownInput(false), "false");
});

test("normalizeMarkdownInput: BOM, line endings and NUL", () => {
  assert.strictEqual(I.normalizeMarkdownInput("\uFEFF# a"), "# a");
  assert.strictEqual(I.normalizeMarkdownInput("a\uFEFFb"), "a\uFEFFb");
  assert.strictEqual(I.normalizeMarkdownInput("a\r\nb\rc\nd\r"), "a\nb\nc\nd\n");
  assert.strictEqual(I.normalizeMarkdownInput("a\0b"), "a\uFFFDb");
  assert.strictEqual(I.normalizeMarkdownInput(null), "");
  assert.strictEqual(I.normalizeMarkdownInput(7), "7");
});
