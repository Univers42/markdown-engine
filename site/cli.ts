// The `markengine` command.
//   markengine build [folder] [--out dir] [--strict]   build the site
//   markengine check [folder]                          check it, write nothing
//   markengine dev [folder] [--port n]                 serve it, rebuild on change
// Every problem is printed as `file:line`. `--strict` and `check` exit 1 on
// any error (a broken link, a page that failed); warnings never fail.

import { formatDiagnostics } from "../markdown/formatDiagnostics";
import { build, type BuildResult } from "./build";
import { dev } from "./dev";

const USAGE = "usage: markengine build [folder] [--out dir] [--strict]\n       markengine check [folder]\n       markengine dev [folder] [--port n]\n";

async function main(argv: string[]): Promise<number> {
  const [command, ...rest] = argv;
  if (command !== "build" && command !== "check" && command !== "dev") {
    process.stderr.write(USAGE);
    return command === undefined || command === "--help" ? 0 : 2;
  }
  let root = ".";
  let outDir: string | undefined;
  let strict = command === "check";
  let port = 3000;
  for (let index = 0; index < rest.length; index++) {
    if (rest[index] === "--out") outDir = rest[++index];
    else if (rest[index] === "--strict") strict = true;
    else if (rest[index] === "--port") port = Number(rest[++index]);
    else root = rest[index];
  }
  if (command === "dev") {
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error("--port takes a number from 0 to 65535.");
    const server = await dev(root, { port, onBuild: (result) => report(result, "Built") });
    process.stdout.write(`Serving on ${server.url} — edits rebuild and reload the page.\n`);
    return new Promise(() => undefined);
  }
  const result = await build(root, outDir ? { outDir } : {}, { write: command === "build" });
  const errors = report(result, command === "build" ? "Built" : "Checked");
  if (result.pages.length === 0) return 1;
  return strict && errors > 0 ? 1 : 0;
}

/** Prints the diagnostics and a count line; returns the error count. */
function report(result: BuildResult, verb: "Built" | "Checked"): number {
  for (const diagnostic of result.diagnostics) {
    const source = diagnostic.file ? result.sources.get(diagnostic.file) ?? "" : "";
    process.stderr.write(`${formatDiagnostics([diagnostic], source, { file: diagnostic.file ?? "site" })}\n`);
  }
  const errors = result.diagnostics.filter((diagnostic) => diagnostic.severity === "error").length;
  const warnings = result.diagnostics.length - errors;
  const pages = `${result.pages.length} ${result.pages.length === 1 ? "page" : "pages"}`;
  const where = verb === "Built" ? ` into ${result.config.outDir}` : "";
  process.stdout.write(`${verb} ${pages}${where}: ${errors} ${errors === 1 ? "error" : "errors"}, ${warnings} ${warnings === 1 ? "warning" : "warnings"}.\n`);
  return errors;
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (error: unknown) => {
    process.stderr.write(`markengine: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  },
);
