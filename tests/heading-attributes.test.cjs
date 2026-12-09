"use strict";

// M7: `{.class #id --property=value}` after a heading's text, read by the
// headingAttributes() transform. Without it the group stays text.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");
const render = (src, transform) => E.renderHtml(E.parse(src), { blockState: false, transform });

test("heading attributes: without the transform the group stays in the text", () => {
  assert.strictEqual(render("## Waterloo {.defeat}"), '<h2 id="waterloo-defeat">Waterloo {.defeat}</h2>');
});

test("heading attributes: classes, id and properties go onto the heading", () => {
  assert.strictEqual(
    render("## Waterloo {.defeat .wide #w1815 --md-color-link=crimson}", [E.headingAttributes()]),
    '<h2 id="w1815" class="defeat wide" style="--md-color-link:crimson">Waterloo</h2>',
  );
});

test("heading attributes: without an id the slug is taken from the text left", () => {
  assert.strictEqual(render("## **Elba** island {.exile}", [E.headingAttributes()]), '<h2 id="elba-island" class="exile"><strong>Elba</strong> island</h2>');
});

test("heading attributes: a group with any other token is left as text", () => {
  assert.strictEqual(render("## Set {a, b}", [E.headingAttributes()]), '<h2 id="set-a-b">Set {a, b}</h2>');
  assert.strictEqual(render("## Odd {.x y}", [E.headingAttributes()]), '<h2 id="odd-x-y">Odd {.x y}</h2>');
});

test("heading attributes: the contents and unique ids see the clean text", () => {
  const html = render("## Intro {.a}\n\n## Intro {.b}", [E.headingAttributes(), E.uniqueHeadingIds(), E.tableOfContents()]);
  assert.match(html, /<h2 id="intro-1" class="b">Intro<\/h2>/);
  assert.ok(!html.includes("{."));
});
