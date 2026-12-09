// esbuild's text loader: a stylesheet or browser script imported by the site
// is its source text (`.mjs` is the browser script's extension, used for nothing else).
declare module "*.css" {
  const text: string;
  export default text;
}

declare module "*.mjs" {
  const text: string;
  export default text;
}
