"use strict";

// Spec 2026-12-09 §5.2 (plan M2 Task 1): parse(source, { positions: true })
// puts the 1-based first and last source line on every block, list item,
// task item and table row. Off by default, so the default tree is unchanged.
const test = require("node:test");
const assert = require("node:assert");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");
const CORPUS = readFileSync(join(__dirname, "fixtures/golden/corpus.md"), "utf8");

const span = (node) => [node.line, node.endLine];
const doc = (...lines) => lines.join("\n");
const parsed = (source) => E.parse(source, { positions: true });

function stripPositions(value) {
  if (Array.isArray(value)) return value.map(stripPositions);
  if (value === null || typeof value !== "object") return value;
  const out = Object.create(Object.getPrototypeOf(value));
  for (const [key, child] of Object.entries(value)) {
    if (key !== "line" && key !== "endLine") out[key] = stripPositions(child);
  }
  return out;
}

function hasPositionKey(value) {
  if (Array.isArray(value)) return value.some(hasPositionKey);
  if (value === null || typeof value !== "object") return false;
  return "line" in value || "endLine" in value || Object.values(value).some(hasPositionKey);
}

// Every block (at a block position), list item, task item and table row.
function positionedNodes(blocks, out = []) {
  for (const node of blocks) {
    if (!E.isBlockNode(node) && node.type !== "task_item") continue;
    out.push(node);
    if (node.type === "table") out.push(node.head, ...node.rows);
    if (Array.isArray(node.children)) positionedNodes(node.children, out);
  }
  return out;
}

test("positions: top-level blocks of a mixed document", () => {
  const blocks = parsed(doc(
    "# Title",        // 1
    "",               // 2
    "Para line one",  // 3
    "line two",       // 4
    "",               // 5
    "```js",          // 6
    "code",           // 7
    "```",            // 8
    "",               // 9
    "- a",            // 10
    "- b",            // 11
    "",               // 12
    "---",            // 13
    "",               // 14
    "| h | i |",      // 15
    "|---|---|",      // 16
    "| 1 | 2 |",      // 17
    "| 3 |",          // 18
    "",               // 19
    "",               // 20
  ));
  assert.deepStrictEqual(blocks.map((b) => [b.type, ...span(b)]), [
    ["heading", 1, 1],
    ["paragraph", 3, 4],
    ["code_block", 6, 8],
    ["unordered_list", 10, 11],
    ["thematic_break", 13, 13],
    ["table", 15, 18],
  ]);
  assert.deepStrictEqual(blocks[3].children.map(span), [[10, 10], [11, 11]]);
  assert.deepStrictEqual(span(blocks[5].head), [15, 15]);
  assert.deepStrictEqual(blocks[5].rows.map(span), [[17, 17], [18, 18]]);
});

test("positions: front matter is lines 1..n and later lines keep their numbers", () => {
  const blocks = parsed(doc(
    "---",                        // 1
    "title: x",                   // 2
    "---",                        // 3
    "[ref]: https://example.com", // 4
    "# After",                    // 5
    "",                           // 6
    "[other]: https://x.y",       // 7
    "Text [ref].",                // 8
  ));
  assert.deepStrictEqual(blocks.map((b) => [b.type, ...span(b)]), [
    ["front_matter", 1, 3],
    ["heading", 5, 5],
    ["paragraph", 8, 8],
  ]);
});

test("positions: a block in a quote in a list item, after front matter and removed definitions", () => {
  const blocks = parsed(doc(
    "---",                    // 1
    "a: 1",                   // 2
    "---",                    // 3
    "[ref]: https://x.y",     // 4
    "- item",                 // 5
    "",                       // 6
    "  > quote line",         // 7
    "  >",                    // 8
    "  > ```",                // 9
    "  > code",               // 10
    "  > ```",                // 11
  ));
  const list = blocks[1];
  assert.deepStrictEqual([list.type, ...span(list)], ["unordered_list", 5, 11]);
  const item = list.children[0];
  assert.deepStrictEqual(span(item), [5, 11]);
  const [para, quote] = item.children;
  assert.deepStrictEqual([para.type, ...span(para)], ["paragraph", 5, 5]);
  assert.deepStrictEqual([quote.type, ...span(quote)], ["blockquote", 7, 11]);
  assert.deepStrictEqual(quote.children.map((b) => [b.type, ...span(b)]), [
    ["paragraph", 7, 7],
    ["code_block", 9, 11],
  ]);
});

test("positions: container, callout, toggle, footnote definition, task and ordered lists", () => {
  const blocks = parsed(doc(
    ":::note",          // 1
    "inside",           // 2
    ":::",              // 3
    "",                 // 4
    "> [!NOTE] Title",  // 5
    "> body",           // 6
    "",                 // 7
    "> [toggle] Sum",   // 8
    "  toggled",        // 9
    "",                 // 10
    "[^1]: note text",  // 11
    "  more",           // 12
    "",                 // 13
    "- [ ] todo",       // 14
    "- [x] done",       // 15
    "",                 // 16
    "1. one",           // 17
    "2. two",           // 18
  ));
  assert.deepStrictEqual(blocks.map((b) => [b.type, ...span(b)]), [
    ["container", 1, 3],
    ["callout", 5, 6],
    ["toggle", 8, 9],
    ["footnote_def", 11, 12],
    ["task_list", 14, 15],
    ["ordered_list", 17, 18],
  ]);
  const [container, callout, toggle, footnote, tasks, ordered] = blocks;
  assert.deepStrictEqual(span(container.children[0]), [2, 2]);
  assert.deepStrictEqual(span(callout.children[0]), [6, 6]);
  assert.deepStrictEqual(span(toggle.children[0]), [9, 9]);
  assert.deepStrictEqual(span(footnote.children[0]), [11, 12]);
  assert.deepStrictEqual(tasks.children.map(span), [[14, 14], [15, 15]]);
  assert.deepStrictEqual(span(tasks.children[1].children[0]), [15, 15]);
  assert.deepStrictEqual(ordered.children.map(span), [[17, 17], [18, 18]]);
});

test("positions: an unclosed fence ends at the last non-blank line", () => {
  const blocks = parsed("text\n\n```\ncode\nmore\n\n");
  assert.deepStrictEqual(blocks.map((b) => [b.type, ...span(b)]), [
    ["paragraph", 1, 1],
    ["code_block", 3, 5],
  ]);
});

test("positions: blocks past the nesting cap keep their line", () => {
  const source = `para\n\n${"> ".repeat(40)}deep`;
  const nodes = positionedNodes(parsed(source));
  for (const node of nodes) assert.ok(node.line >= 1, JSON.stringify(node).slice(0, 80));
  assert.strictEqual(nodes.at(-1).line, 3);
});

test("positions: off by default, and the positioned tree is the default tree plus lines", () => {
  for (const htmlSubset of [false, true]) {
    const plain = E.parse(CORPUS, { htmlSubset });
    const withLines = E.parse(CORPUS, { htmlSubset, positions: true });
    assert.strictEqual(hasPositionKey(plain), false);
    assert.deepStrictEqual(stripPositions(withLines), plain);
    for (const node of positionedNodes(withLines)) {
      assert.ok(Number.isInteger(node.line) && node.line >= 1, `${node.type} has no line`);
      assert.ok(node.endLine >= node.line, `${node.type} ends before it starts`);
    }
  }
});
