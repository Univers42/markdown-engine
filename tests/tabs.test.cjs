"use strict";

// M7: tabs and code groups, drawn with radio buttons and CSS: no script. Opt-in.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");
const render = (src, opts) => E.renderHtml(E.parse(src), { blockState: false, ...opts });

const TABS = ":::tabs\n:::tab Paris\nCapital.\n:::\n:::tab Ajaccio\nBirthplace.\n:::\n:::";

test("tabs: off by default, a tabs block stays a plain container", () => {
  assert.ok(!render(TABS).includes("<input"));
});

test("tabs: one radio, label and panel per tab, the first checked", () => {
  assert.strictEqual(
    render(TABS, { tabs: true }),
    '<div class="md-container md-container-tabs md-tabs">\n' +
      '<input type="radio" class="md-tab-input" name="md-tabs-1" id="md-tabs-1-1" checked>\n' +
      '<label for="md-tabs-1-1">Paris</label>\n' +
      '<div class="md-tab-panel">\n<p>Capital.</p>\n</div>\n' +
      '<input type="radio" class="md-tab-input" name="md-tabs-1" id="md-tabs-1-2">\n' +
      '<label for="md-tabs-1-2">Ajaccio</label>\n' +
      '<div class="md-tab-panel">\n<p>Birthplace.</p>\n</div>\n' +
      "</div>",
  );
});

test("tabs: a code group labels each code block by its title, else its language", () => {
  const html = render(':::tabs\n```js title="app.js"\nrun()\n```\n```sh\nnpm i\n```\n:::', { tabs: true });
  assert.match(html, /<label for="md-tabs-1-1">app\.js<\/label>/);
  assert.match(html, /<label for="md-tabs-1-2">sh<\/label>/);
});

test("tabs: groups are numbered apart, labels are escaped", () => {
  const html = render(`${TABS}\n\n:::tabs\n:::tab <b>&\nx\n:::\n:::`, { tabs: true });
  assert.match(html, /name="md-tabs-2"/);
  assert.match(html, /<label for="md-tabs-2-1">&lt;b&gt;&amp;<\/label>/);
});

test("tabs: anything but tabs and code inside leaves a plain container", () => {
  const html = render(":::tabs\nloose paragraph\n:::tab A\nx\n:::\n:::", { tabs: true });
  assert.ok(!html.includes("<input"));
});

test("tabs: an unnamed tab is called by its number", () => {
  assert.match(render(":::tabs\n:::tab\nx\n:::\n:::", { tabs: true }), /<label for="md-tabs-1-1">Tab 1<\/label>/);
});
