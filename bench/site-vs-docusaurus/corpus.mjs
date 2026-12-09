// Writes the benchmark corpus: a home page and `folders` × `pages` pages that both
// MarkEngine and Docusaurus read (CommonMark only: no MDX, no containers).
//   node corpus.mjs <out-dir> [folders=20] [pages=50]
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [out, folders = "20", pages = "50"] = process.argv.slice(2);
if (!out) throw new Error("usage: node corpus.mjs <out-dir> [folders] [pages]");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "index.md"), "---\ntitle: Home\nslug: /\n---\n\nThe benchmark corpus.\n");

const paragraph = (n) =>
  `Section ${n} explains one idea in plain words. It uses **strong**, *emphasis* and \`code\`. ` +
  "A second sentence gives the paragraph a realistic length, about what a docs page holds between two headings.";

for (let f = 1; f <= Number(folders); f++) {
  const dir = join(out, `section-${f}`);
  mkdirSync(dir, { recursive: true });
  for (let p = 1; p <= Number(pages); p++) {
    const sections = [1, 2, 3, 4].map((s) => `## Part ${s}\n\n${paragraph(p)}\n\n${paragraph(p + s)}\n\n- one\n- two\n- three\n`);
    const next = p < Number(pages) ? `\n[Next](./page-${p + 1}.md)\n` : "";
    writeFileSync(
      join(dir, `page-${p}.md`),
      `---\ntitle: Page ${f}.${p}\nsidebar_position: ${p}\n---\n\n${sections.join("\n")}\n` +
        "```js\nexport function add(a, b) {\n  return a + b;\n}\n```\n\n| Name | Value |\n| --- | --- |\n| a | 1 |\n| b | 2 |\n" +
        next,
    );
  }
}
console.log(`${Number(folders) * Number(pages) + 1} pages in ${out}`);
