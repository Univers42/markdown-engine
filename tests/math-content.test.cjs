"use strict";

// Spec 2026-12-09 §5.4: a `$$` line never loses its formula, and never
// swallows the rest of the document.
const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { assertLinearGrowth } = require("./support/linearity.cjs");

const E = loadMarkengine("index.ts");
const text = (value) => ({ type: "text", value });
const para = (...children) => ({ type: "paragraph", children });

test("math: the fenced form is unchanged", () => {
  assert.deepStrictEqual(E.parse("$$\na = b\nc\n$$\nafter"), [
    { type: "math_block", value: "a = b\nc" },
    para(text("after")),
  ]);
});

test("math: a one-line $$body$$ is a block holding the body, and the next line survives", () => {
  assert.deepStrictEqual(E.parse("$$x^2$$\nafter"), [
    { type: "math_block", value: "x^2" },
    para(text("after")),
  ]);
  assert.deepStrictEqual(E.parse("  $$ x^2 $$  "), [{ type: "math_block", value: "x^2" }]);
});

test("math: $$body$$ followed by text is a paragraph with inline math", () => {
  assert.deepStrictEqual(E.parse("$$x^2$$ and $a$\nnext"), [
    para(
      { type: "math_inline", value: "x^2" },
      text(" and "),
      { type: "math_inline", value: "a" },
      text(" next"),
    ),
  ]);
  assert.match(E.renderHtml(E.parse("$$x^2$$ and $a$")), /x\^2/);
  assert.deepStrictEqual(E.parseInline("see $$e=mc^2$$ here"), [
    text("see "),
    { type: "math_inline", value: "e=mc^2" },
    text(" here"),
  ]);
});

test("math: text on the opening line is the first line of the block", () => {
  assert.deepStrictEqual(E.parse("$$ a = b\nc\n$$\nafter"), [
    { type: "math_block", value: "a = b\nc" },
    para(text("after")),
  ]);
});

test("math: a closing $$ at the end of a line closes the block", () => {
  assert.deepStrictEqual(E.parse("$$ a = b\n+ c $$\nafter"), [
    { type: "math_block", value: "a = b\n+ c" },
    para(text("after")),
  ]);
  assert.deepStrictEqual(E.parse("$$\na\nb $$\nafter"), [
    { type: "math_block", value: "a\nb" },
    para(text("after")),
  ]);
});

test("math: an unclosed opener keeps its content to the end of input", () => {
  assert.deepStrictEqual(E.parse("$$x"), [{ type: "math_block", value: "x" }]);
  assert.deepStrictEqual(E.parse("$$x\ny"), [{ type: "math_block", value: "x\ny" }]);
  assert.deepStrictEqual(E.parse("$$"), [{ type: "math_block", value: "" }]);
});

test("math: degenerate dollar runs neither throw nor swallow what follows", () => {
  for (const source of ["$$$$", "$$ $$", "$$$$$", "$$$$$$ x", "a $$ b", "$$a$$$", "$$ $$ $$"]) {
    let blocks;
    assert.doesNotThrow(() => { blocks = E.parse(`${source}\n\nafter`); }, source);
    assert.deepStrictEqual(blocks.at(-1), para(text("after")), source);
    assert.doesNotThrow(() => E.renderHtml(blocks), source);
  }
  assert.deepStrictEqual(E.parse("$$$\n\nkept"), [{ type: "math_block", value: "$\n\nkept" }]);
  const joined = E.parse("text\n$$x$$ more\nend");
  assert.strictEqual(joined.length, 1);
  assert.deepStrictEqual(
    joined[0].children.filter((node) => node.type === "math_inline"),
    [{ type: "math_inline", value: "x" }],
  );
  assert.deepStrictEqual(E.parseInline("a $$ b"), [text("a $$ b")]);
  assert.deepStrictEqual(E.parseInline("$$$$"), [text("$$$$")]);
});

test("math: dollar-heavy lines stay linear", () => {
  const shapes = { pairs: "$$a ", triples: "$$$ ", mixed: "$ $$ ", openers: "$$a$ " };
  for (const [name, unit] of Object.entries(shapes)) {
    assertLinearGrowth(`inline ${name}`, E.parseInline, (size) => unit.repeat(Math.ceil(size / unit.length)));
    assertLinearGrowth(`block ${name}`, E.parse, (size) => `${unit.repeat(40)}\n`.repeat(Math.ceil(size / (unit.length * 40))));
  }
});
