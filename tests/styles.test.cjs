"use strict";

// M4: the stylesheet takes every visual value from a variable, and every theme declares them all.

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const STYLES = path.join(__dirname, "..", "styles");
const read = (file) => fs.readFileSync(path.join(STYLES, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const THEMES = ["light", "dark", "high-contrast"];
const sheet = read("markengine.css");
const themes = Object.fromEntries(THEMES.map((name) => [name, read(`themes/${name}.css`)]));

/** Last declared value of each custom property in a theme file. */
function declared(css) {
  const values = new Map();
  for (const [, name, value] of css.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)) values.set(name, value.trim());
  return values;
}

function luminance(hex) {
  const channel = (offset) => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a, b) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

test("styles: every variable the stylesheet uses without a fallback is declared in every theme", () => {
  const used = new Set([...sheet.matchAll(/var\(\s*(--md-[\w-]+)\s*\)/g)].map((match) => match[1]));
  for (const own of declared(sheet).keys()) used.delete(own); // set by the stylesheet itself, from theme variables
  assert.ok(used.size > 20, `only ${used.size} variables found`);
  for (const theme of THEMES) {
    const values = declared(themes[theme]);
    for (const name of used) assert.ok(values.has(name), `${name} is not declared in themes/${theme}.css`);
  }
});

test("styles: theme files declare nothing but --md-* properties", () => {
  for (const theme of THEMES) {
    const body = themes[theme].replace(/@(?:media|layer)[^{;]*\{/g, "").replace(/[^{}]*\{/g, "").replace(/\}/g, "");
    for (const declaration of body.split(";").map((part) => part.trim()).filter(Boolean)) {
      assert.match(declaration, /^--md-[\w-]+\s*:/, `themes/${theme}.css: ${declaration}`);
    }
  }
});

test("styles: the stylesheet contains no colour literal", () => {
  const NAMED = "black|white|red|green|blue|yellow|orange|purple|gray|grey|silver|navy|teal|pink|brown|gold|cyan|magenta";
  for (const [, property, value] of sheet.matchAll(/([\w-]+)\s*:\s*([^;{}]+)[;}]/g)) {
    assert.doesNotMatch(value, /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/, `${property}: ${value}`);
    assert.doesNotMatch(value, new RegExp(`(?<![\\w-])(?:${NAMED})(?![\\w-])`, "i"), `${property}: ${value}`);
  }
});

test("styles: text, links and code meet WCAG contrast in every theme", () => {
  const PAIRS = [["--md-color-text", "--md-color-bg"], ["--md-color-link", "--md-color-bg"], ["--md-color-code-text", "--md-color-code-bg"]];
  for (const theme of THEMES) {
    const values = declared(themes[theme]);
    const minimum = theme === "high-contrast" ? 7 : 4.5;
    for (const [fg, bg] of PAIRS) {
      for (const name of [fg, bg]) assert.match(values.get(name) ?? "", /^#[0-9a-fA-F]{6}$/, `${theme}: ${name} must be 6-digit hex`);
      const ratio = contrast(values.get(fg), values.get(bg));
      assert.ok(ratio >= minimum, `${theme}: ${fg} on ${bg} is ${ratio.toFixed(2)}, below ${minimum}`);
    }
  }
});

test("styles: contrast arithmetic matches the WCAG reference values", () => {
  assert.strictEqual(Math.round(contrast("#ffffff", "#000000")), 21);
  assert.strictEqual(contrast("#777777", "#ffffff").toFixed(2), "4.48");
});
