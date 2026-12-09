"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { loadMarkengine } = require("./support/loadMarkengine.cjs");

const E = loadMarkengine("index.ts");

test("formatDiagnostics: file, line, quoted source and hint", () => {
  const source = "# Doc\n\n## Setup\n\ntext\n\n## Setup\n";
  const diagnostic = {
    code: "duplicate-heading-id",
    severity: "warning",
    message: 'This heading id "setup" is already used on line 3.',
    line: 7,
    hint: "Give one of them an explicit id: ## Setup {#setup-2}",
  };
  assert.strictEqual(
    E.formatDiagnostics([diagnostic], source, { file: "docs/intro.md" }),
    [
      'docs/intro.md:7: warning duplicate-heading-id: This heading id "setup" is already used on line 3.',
      "    7 | ## Setup",
      "        hint: Give one of them an explicit id: ## Setup {#setup-2}",
    ].join("\n"),
  );
});

test("formatDiagnostics: no line, no hint, default file, blank line between entries", () => {
  const out = E.formatDiagnostics(
    [
      { code: "input-too-large", severity: "warning", message: "Too big." },
      { code: "internal-error", severity: "error", message: "Boom.", line: 1 },
    ],
    "first\nsecond",
  );
  assert.strictEqual(out, "<input>: warning input-too-large: Too big.\n\n<input>:1: error internal-error: Boom.\n    1 | first");
});

test("formatDiagnostics: empty list gives an empty string", () => {
  assert.strictEqual(E.formatDiagnostics([], "x"), "");
});

test("formatDiagnostics: the quoted line is cut at 160 characters and control characters are replaced", () => {
  const source = `a\u001B[31m\tb${"x".repeat(300)}`;
  const out = E.formatDiagnostics([{ code: "c", severity: "warning", message: "m\nforged", line: 1 }], source);
  const [head, quoted] = out.split("\n");
  assert.strictEqual(head, "<input>:1: warning c: m\uFFFDforged");
  assert.strictEqual(quoted, `    1 | a\uFFFD[31m\uFFFDb${"x".repeat(152)}`);
  assert.strictEqual(out.split("\n").length, 2);
});

test("formatDiagnostics: lines are those parseDocument numbers (CRLF, BOM)", () => {
  const source = "\uFEFF# A\r\n\r\n# A\r\n";
  const { diagnostics } = E.parseDocument(source);
  assert.strictEqual(diagnostics.length, 1);
  assert.match(E.formatDiagnostics(diagnostics, source), /^<input>:3: warning duplicate-heading-id: .*\n    3 \| # A\n/);
});

test("formatDiagnostics: a line past the end or not a positive integer quotes nothing and does not throw", () => {
  const at = (line) => E.formatDiagnostics([{ code: "c", severity: "warning", message: "m", line }], "one");
  assert.strictEqual(at(9), "<input>:9: warning c: m");
  assert.strictEqual(at(0), "<input>: warning c: m");
  assert.strictEqual(at(1.5), "<input>: warning c: m");
});

test("formatDiagnostics: every diagnostic of a fuzzed document formats", () => {
  const source = "---\nx\n\n# A\n\n[t][none]\n\n# A\n\n```\nopen\n";
  const { diagnostics } = E.parseDocument(source);
  const out = E.formatDiagnostics(diagnostics, source, { file: "a.md" });
  assert.strictEqual(out.split("\n\n").length, diagnostics.length);
  assert.match(out, /a\.md:6: warning undefined-reference: /);
});
