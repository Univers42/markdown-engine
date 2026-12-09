// esbuild's text loader: a stylesheet imported by the site is its source text.
declare module "*.css" {
  const text: string;
  export default text;
}
