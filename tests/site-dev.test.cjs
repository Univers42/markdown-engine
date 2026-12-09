"use strict";

// M13: `markengine dev` serves the build, injects the reload script, and
// rebuilds and tells open pages when a page changes.

const test = require("node:test");
const assert = require("node:assert");
const { mkdtempSync, mkdirSync, writeFileSync } = require("node:fs");
const { join } = require("node:path");
const { tmpdir } = require("node:os");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const { dev } = loadMarkengine("site/dev.ts");

test("dev: serves pages with the reload script and reloads them on change", { timeout: 20_000 }, async () => {
  const root = mkdtempSync(join(tmpdir(), "markengine-dev-"));
  mkdirSync(join(root, "docs", "guide"), { recursive: true });
  writeFileSync(join(root, "docs", "index.md"), "# Home\n\nFirst.");
  writeFileSync(join(root, "docs", "guide", "index.md"), "# Guide");
  const server = await dev(root, { port: 0 });
  try {
    const home = await fetch(server.url);
    const html = await home.text();
    assert.strictEqual(home.status, 200);
    assert.match(html, /First\./);
    assert.match(html, /new EventSource\("\/__markengine\/events"\)/);
    const css = html.match(/href="\/(assets\/markengine\.[0-9a-f]{8}\.css)"/)[1];
    assert.strictEqual((await fetch(`${server.url}${css}`)).headers.get("content-type"), "text/css; charset=utf-8");
    assert.strictEqual((await fetch(`${server.url}guide`, { redirect: "manual" })).headers.get("location"), "/guide/");
    const missing = await fetch(`${server.url}missing/`);
    assert.strictEqual(missing.status, 404);
    assert.match(await missing.text(), /Page not found/);
    assert.strictEqual((await fetch(`${server.url}..%2f..%2fetc/passwd`)).status, 403);

    const events = await fetch(`${server.url.replace(/\/$/, "")}/__markengine/events`);
    const reader = events.body.getReader();
    await reader.read(); // ": connected"
    const rebuilt = server.rebuilt();
    writeFileSync(join(root, "docs", "index.md"), "# Home\n\nSecond.");
    await rebuilt;
    assert.match(new TextDecoder().decode((await reader.read()).value), /data: reload/);
    assert.match(await (await fetch(server.url)).text(), /Second\./);
    await reader.cancel();
  } finally {
    await server.close();
  }
});
