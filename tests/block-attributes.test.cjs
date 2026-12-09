"use strict";

// M7: block attributes on containers, style fences and trusted HTML: all opt-in.

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");
const { createRandom } = require("./support/seededRandom.cjs");

const E = loadMarkengine("index.ts");
const PLAIN = { blockState: false };
const render = (src, opts) => E.renderHtml(E.parse(src), { ...PLAIN, ...opts });

test("block attributes: off by default, the brace group stays in data-params", () => {
  assert.strictEqual(
    render(":::card Austerlitz {.victory #aus}\nx\n:::"),
    '<div class="md-container md-container-card" data-params="Austerlitz {.victory #aus}">\n<p>x</p>\n</div>',
  );
});

test("block attributes: classes, id and custom properties come out of the brace group", () => {
  assert.strictEqual(
    render(":::card Austerlitz {.victory .big #aus --accent=crimson}\nx\n:::", { blockAttributes: true }),
    '<div class="md-container md-container-card victory big" data-params="Austerlitz" id="aus" style="--accent:crimson">\n<p>x</p>\n</div>',
  );
  assert.strictEqual(
    render(":::grid {cols=2 .numbered}\nx\n:::", { blockAttributes: true }),
    '<div class="md-container md-container-grid numbered" data-params="{cols=2}">\n<p>x</p>\n</div>',
  );
  assert.strictEqual(
    render(":::timeline {.compact}\nx\n:::", { blockAttributes: true }),
    '<div class="md-container md-container-timeline compact">\n<p>x</p>\n</div>',
  );
});

test("block attributes: what is not a safe class, id or property stays in data-params, escaped", () => {
  const out = render(':::card T {.ok .x<y #a"b --c=url(x) --d=1;e .9 #}\nx\n:::', { blockAttributes: true });
  assert.match(out, /^<div class="md-container md-container-card ok" data-params="T \{\.x&lt;y #a&quot;b --c=url\(x\) --d=1;e \.9 #\}">/);
  assert.doesNotMatch(out, /<y|style=/);
});

test("block attributes: composes with the classes option and keeps a single class attribute", () => {
  const out = render(":::note {.mine}\nx\n:::", { blockAttributes: true, classes: { container: "host" } });
  assert.strictEqual(out, '<div class="md-container md-container-note host mine">\n<p>x</p>\n</div>');
});

test("style fences: a css fence marked style becomes a style element, only when asked", () => {
  const src = "```css style\n.md-container-card { color: crimson; }\n```";
  assert.match(render(src), /^<pre data-meta="style"><code class="language-css">/);
  assert.strictEqual(render(src, { styleBlocks: true }), "<style>\n.md-container-card { color: crimson; }\n</style>");
  assert.strictEqual(render(src, { styleBlocks: true, codeFrames: true }), "<style>\n.md-container-card { color: crimson; }\n</style>");
  assert.match(render("```css\na{}\n```", { styleBlocks: true }), /^<pre><code class="language-css">/);
});

test("style fences: the content cannot close the style element", () => {
  const out = render("```css style\n</style><script>alert(1)</script>\n```", { styleBlocks: true });
  assert.strictEqual(out.match(/<\/style/gi).length, 1);
  assert.doesNotMatch(out, /<script/i);
});

test("trusted html: raw HTML is kept as written only when asked", () => {
  const src = '<div class="x" data-k="v">raw</div>';
  assert.doesNotMatch(render(src), /class="x"/);
  assert.strictEqual(render(src, { trustedHtml: true }), src);
  assert.strictEqual(render(src, { trustedHtml: true, sanitizeHtml: true }), "<!-- sanitized html block -->");
});

test("fuzz: block attributes never throw and never let markup through", () => {
  const random = createRandom(77);
  const parts = [".a", "#b", "--c=1", "{", "}", "<x>", '"', "'", " ", "cols=2", ":::", "\n", "card", ".", "#", "&"];
  for (let run = 0; run < 300; run++) {
    let brace = "";
    for (let i = 0; i < 1 + Math.floor(random() * 8); i++) brace += parts[Math.floor(random() * parts.length)] + (random() < 0.5 ? " " : "");
    const out = render(`:::card t {${brace}}\nbody\n:::`, { blockAttributes: true });
    assert.doesNotMatch(out, /<x>/);
  }
});
