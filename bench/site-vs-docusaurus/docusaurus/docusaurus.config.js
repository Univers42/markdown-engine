// The smallest Docusaurus site that builds the corpus: docs only, CommonMark
// for .md files (no MDX), no blog. The same work MarkEngine does.
module.exports = {
  title: "Bench",
  url: "https://example.org",
  baseUrl: "/",
  onBrokenLinks: "throw",
  markdown: { format: "detect" },
  presets: [["classic", { docs: { routeBasePath: "/" }, blog: false, theme: {} }]],
};
