#!/usr/bin/env bash
# Builds the same 1,000-page corpus with MarkEngine and with Docusaurus and
# prints wall time and peak memory for each. Not run in CI: Docusaurus needs a
# ~300 MB install. First run: (cd docusaurus && npm install).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
engine="$here/../.."
work="${TMPDIR:-/tmp}/markengine-vs-docusaurus"
rm -rf "$work" && mkdir -p "$work/markengine"

node "$here/corpus.mjs" "$work/markengine/docs" "${FOLDERS:-20}" "${PAGES:-50}"
(cd "$engine" && npm run -s build:site)

measure() { # label, command...
  local label="$1"; shift
  /usr/bin/time -f "$label: %e s wall, %M KB peak" "$@" >/dev/null 2>"$work/$label.err" || { cat "$work/$label.err"; exit 1; }
  tail -1 "$work/$label.err"
}

measure markengine timeout 600 node "$engine/site/dist/markengine.cjs" build "$work/markengine" --strict

# Cold: no webpack cache from an earlier run.
rm -rf "$here/docusaurus/docs" "$here/docusaurus/build" "$here/docusaurus/.docusaurus" "$here/docusaurus/node_modules/.cache"
cp -r "$work/markengine/docs" "$here/docusaurus/docs"
measure docusaurus timeout 1800 bash -c "cd '$here/docusaurus' && npx docusaurus build"
