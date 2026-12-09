// The site generator's library surface, as the tests and other tools use it.

/**
 * Builds the site in a folder.
 * @example
 * const result = await build("my-site"); // writes my-site/build/
 * result.pages.map((page) => page.route); // ["/", "/guide/intro/"]
 */
export { build } from "./build";
/**
 * Reads the front matter a docs page uses.
 * @example
 * parseFrontMatter("title: Intro\ntags: [a, b]"); // { title: "Intro", tags: ["a", "b"] }
 */
export { parseFrontMatter } from "./frontMatter";
/**
 * The route of a page file.
 * @example
 * routeOf("guide/intro.md"); // "/guide/intro/"
 * routeOf("guide/index.md"); // "/guide/"
 */
export { routeOf } from "./routes";
