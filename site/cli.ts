// The `markengine` command.
//   markengine build [folder] [--out dir] [--strict]   build the site
//   markengine check [folder]                          check it, write nothing
// Every problem is printed as `file:line`. `--strict` and `check` exit 1 on
// any error (a broken link, a page that failed); warnings never fail.

import { formatDiagnostics } from "../markdown/formatDiagnostics";
import { build } from "./build";

const USAGE = "usage: markengine build [folder] [--out dir] [--strict]\n       markengine check [folder]\n";

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command !== "build" && command !== "check") {
    process.stderr.write(USAGE);
    return command === undefined || command === "--help" ? 0 : 2;
  }
  let root = ".";
  let outDir: string | undefined;
  let strict = command === "check";
  for (let index = 0; index < rest.length; index++) {
    if (rest[index] === "--out") outDir = rest[++index];
    else if (rest[index] === "--strict") strict = true;
    else root = rest[index];
  }
  const result = await build(root, outDir ? { outDir } : {}, { write: command === "build" });
  for (const diagnostic of result.diagnostics) {
    const source = diagnostic.file ? result.sources.get(diagnostic.file) ?? "" : "";
    process.stderr.write(`${formatDiagnostics([diagnostic], source, { file: diagnostic.file ?? "site" })}\n`);
  }
  const errors = result.diagnostics.filter((diagnostic) => diagnostic.severity === "error").length;
  const warnings = result.diagnostics.length - errors;
  const pages = `${result.pages.length} ${result.pages.length === 1 ? "page" : "pages"}`;
  const verdict = command === "build" ? `Built ${pages} into ${result.config.outDir}` : `Checked ${pages}`;
  process.stdout.write(`${verdict}: ${errors} ${errors === 1 ? "error" : "errors"}, ${warnings} ${warnings === 1 ? "warning" : "warnings"}.\n`);
  if (result.pages.length === 0) return 1;
  return strict && errors > 0 ? 1 : 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error: unknown) => {
    process.stderr.write(`markengine: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  },
);
