// The `markengine` command. `markengine build [folder] [--out dir]` builds
// the site in `folder` (default: the current folder).

import { formatDiagnostics } from "../markdown/formatDiagnostics";
import { build } from "./build";

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command !== "build") {
    process.stderr.write("usage: markengine build [folder] [--out dir]\n");
    return command === undefined || command === "--help" ? 0 : 2;
  }
  let root = ".";
  let outDir: string | undefined;
  for (let index = 0; index < rest.length; index++) {
    if (rest[index] === "--out") outDir = rest[++index];
    else root = rest[index];
  }
  const result = await build(root, outDir ? { outDir } : {});
  for (const diagnostic of result.diagnostics) {
    const source = diagnostic.file ? result.sources.get(diagnostic.file) ?? "" : "";
    process.stderr.write(`${formatDiagnostics([diagnostic], source, { file: diagnostic.file ?? "site" })}\n`);
  }
  process.stdout.write(`Built ${result.pages.length} ${result.pages.length === 1 ? "page" : "pages"} into ${result.config.outDir}.\n`);
  // A site that built no page failed; problems in pages fail the build only under --strict (M11).
  return result.pages.length === 0 ? 1 : 0;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error: unknown) => {
    process.stderr.write(`markengine: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  },
);
