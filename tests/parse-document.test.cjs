"use strict";

// Spec 2026-12-09 §5.1: parseDocument accepts anything, never throws, and
// says what went wrong instead of returning an unexplained empty page.
const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");

const POSITIONS = { positions: true };

test("parseDocument: a plain string gives parse()'s blocks with positions and no diagnostics", () => {
  const source = "# Title\n\nSome *text*.\n\n- a\n- b\n";
  assert.deepStrictEqual(E.parseDocument(source), { blocks: E.parse(source, POSITIONS), diagnostics: [] });
});

test("parseDocument: CRLF, lone CR and a BOM parse like the LF document", () => {
  const lf = "# Title\n\npara one\nline two\n\n| a |\n|---|\n| 1 |\n";
  const expected = E.parse(lf, POSITIONS);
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
  assert.deepStrictEqual(result.blocks, E.parse(big, POSITIONS));
  assert.ok(result.blocks.length > 0);
  assert.strictEqual(result.diagnostics.length, 1);
  assert.strictEqual(result.diagnostics[0].code, "input-too-large");
  assert.strictEqual(result.diagnostics[0].severity, "warning");
  assert.strictEqual(E.parseDocument(big).diagnostics.length, 0);
});

// Plan M2 Task 3: parser-side warnings, each on the line a text editor shows.
const diagnosticsOf = (source) => E.parseDocument(source).diagnostics;
const codesAndLines = (source) => diagnosticsOf(source).map((d) => [d.code, d.line]);

test("parseDocument: unclosed-fence on the opener's line", () => {
  assert.deepStrictEqual(diagnosticsOf("text\n\n```js\ncode\n"), [{
    code: "unclosed-fence",
    severity: "warning",
    message: "This code fence is never closed, so the code block runs to the end of its section.",
    line: 3,
    hint: "Close it with a line of ```.",
  }]);
  assert.deepStrictEqual(codesAndLines("> quote\n>\n> ~~~~\n> code\n\nafter\n"), [["unclosed-fence", 3]]);
  assert.deepStrictEqual(codesAndLines("```\ncode\n```\n"), []);
});

test("parseDocument: unclosed-math on the opener's line", () => {
  assert.deepStrictEqual(codesAndLines("a\n\n$$\nx^2\n"), [["unclosed-math", 3]]);
  assert.deepStrictEqual(codesAndLines("$$\nx^2\n$$\n\n$$x$$\n"), []);
});

test("parseDocument: unclosed-container on the opener's line", () => {
  assert.deepStrictEqual(codesAndLines("intro\n\n:::note\ntext\n"), [["unclosed-container", 3]]);
  assert.deepStrictEqual(codesAndLines(":::a\n:::b\nx\n:::\n"), [["unclosed-container", 1]]);
  assert.deepStrictEqual(codesAndLines(":::note\ntext\n:::\n"), []);
});

test("parseDocument: unclosed-front-matter when line 1 opens front matter that never closes", () => {
  assert.deepStrictEqual(codesAndLines("---\ntitle: x\n\n# Doc\n"), [["unclosed-front-matter", 1]]);
  assert.deepStrictEqual(codesAndLines("+++\ntitle = 1\n"), [["unclosed-front-matter", 1]]);
  assert.deepStrictEqual(codesAndLines("---\n"), []);
  assert.deepStrictEqual(codesAndLines("---\ntitle: x\n---\n# Doc\n"), []);
});

test("parseDocument: undefined-reference for [text][label] and [label][] only", () => {
  assert.deepStrictEqual(codesAndLines("See [text][nope].\n\n- a\n\n  > and [gone][]\n"), [
    ["undefined-reference", 1],
    ["undefined-reference", 5],
  ]);
  const [diagnostic] = diagnosticsOf("x [t][Missing Label]\n");
  assert.match(diagnostic.message, /"Missing Label"/);
  assert.deepStrictEqual(codesAndLines("[t][ok] [ok][] [shortcut]\n\n[ok]: https://x.y\n"), []);
});

test("parseDocument: nesting-capped once, on the line where the cap was hit", () => {
  assert.deepStrictEqual(codesAndLines(`para\n\n${"> ".repeat(40)}deep\n`), [["nesting-capped", 3]]);
  assert.deepStrictEqual(codesAndLines("> > > fine\n"), []);
});

test("parseDocument: parser and lint diagnostics together, sorted by line", () => {
  const source = "---\nx\n\n# A\n\n[t][none]\n\n# A\n\n```\nopen\n";
  assert.deepStrictEqual(codesAndLines(source), [
    ["unclosed-front-matter", 1],
    ["undefined-reference", 6],
    ["duplicate-heading-id", 8],
    ["unclosed-fence", 10],
  ]);
});

test("parseDocument: CRLF and lone CR lines are the lines an editor shows", () => {
  const lf = "# A\n\ntext\n\n# A\n\n```\ncode\n";
  const expected = [["duplicate-heading-id", 5], ["unclosed-fence", 7]];
  assert.deepStrictEqual(codesAndLines(lf), expected);
  assert.deepStrictEqual(codesAndLines(lf.replaceAll("\n", "\r\n")), expected);
  assert.deepStrictEqual(codesAndLines(lf.replaceAll("\n", "\r")), expected);
});

test("parseDocument: parse() reports nothing and keeps no collector behind", () => {
  const source = "```\nopen\n";
  assert.strictEqual(E.parseDocument(source).diagnostics.length, 1);
  assert.deepStrictEqual(E.parse(source), [{ type: "code_block", lang: "", meta: undefined, value: "open\n" }]);
  assert.strictEqual(E.parseDocument("fine\n").diagnostics.length, 0);
});
