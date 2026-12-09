# MarkEngine vs Docusaurus: building the same site

`run.sh` writes a corpus of 1,001 Markdown pages (a home page and 20 folders of
50 pages, each with four sections, lists, a code block and a table), builds it
with `markengine build --strict` and with `docusaurus build`, and prints the
wall time and peak memory of each. Docusaurus runs cold: its webpack cache is
removed first.

```sh
(cd bench/site-vs-docusaurus/docusaurus && npm install)   # once, ~300 MB
bench/site-vs-docusaurus/run.sh                            # FOLDERS=20 PAGES=50
```

## Results

2026-12-09, 13th Gen Intel(R) Core(TM) i5-13600KF, 20 threads, Node 26.13.0, Docusaurus 3.10.2
(classic preset, docs only, `markdown.format: "detect"` so `.md` is CommonMark).
Three runs each:

| Tool | Wall time | Peak memory |
| --- | --- | --- |
| MarkEngine | 0.55 s, 0.61 s, 0.56 s | 171–174 MB |
| Docusaurus | 27.86 s, 28.65 s, 32.77 s | 3.6–3.9 GB |

About 50 times faster and 22 times less memory on this corpus. Docusaurus
also bundles a React app for client-side navigation; MarkEngine writes static
pages and a 2 KB script, so the outputs are not identical work.

Not run in CI: the install is large and the times depend on the machine.
