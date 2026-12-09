// `blockAttributes: true`: a container opener's trailing `{…}` may carry `.class`,
// `#id` and `--custom-property=value` tokens, written onto the container's element.
//
//   :::card Austerlitz {.victory #austerlitz --md-color-link=crimson}
//
// A token that is not one of those, safely spelled, stays in `data-params` as
// written (escaped by the caller), so nothing is lost. Values allow letters,
// digits and `#%.,-` only: no `;`, quote, bracket or `url(`, so a value cannot
// leave its declaration. Caveat: a brace group over 256 characters is left whole.

const MAX_TEXT = 256;
const MAX_CLASSES = 16;
const CLASS = /^\.([A-Za-z_][\w-]{0,63})$/;
const ID = /^#([A-Za-z][\w-]{0,63})$/;
const PROPERTY = /^(--[A-Za-z][\w-]{0,63})=([\w#%.,-]{1,64})$/;

export interface BlockAttributes {
  /** What remains of the opener's parameters, undefined when nothing does. */
  params: string | undefined;
  /** Space-prefixed, or empty. */
  classes: string;
  id: string | undefined;
  /** `--a:1;--b:2`, or empty. */
  style: string;
}

export function splitBlockAttributes(params: string | undefined): BlockAttributes {
  const none: BlockAttributes = { params, classes: "", id: undefined, style: "" };
  if (params === undefined || !params.endsWith("}")) return none;
  const open = params.lastIndexOf("{");
  if (open < 0 || params.length - open > MAX_TEXT) return none;

  const kept: string[] = [];
  const classes: string[] = [];
  const declarations: string[] = [];
  let id: string | undefined;
  for (const token of params.slice(open + 1, -1).split(/\s+/)) {
    if (token === "") continue;
    const cls = CLASS.exec(token);
    const anchor = ID.exec(token);
    const property = PROPERTY.exec(token);
    if (cls !== null && classes.length < MAX_CLASSES) classes.push(cls[1]);
    else if (anchor !== null && id === undefined) id = anchor[1];
    else if (property !== null && declarations.length < MAX_CLASSES) declarations.push(`${property[1]}:${property[2]}`);
    else kept.push(token);
  }

  const before = params.slice(0, open).trimEnd();
  const rest = kept.length > 0 ? `{${kept.join(" ")}}` : "";
  const remaining = before && rest ? `${before} ${rest}` : before || rest;
  return {
    params: remaining || undefined,
    classes: classes.map((name) => ` ${name}`).join(""),
    id,
    style: declarations.join(";"),
  };
}
