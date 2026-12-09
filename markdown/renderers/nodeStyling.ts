// Node styling — classes and attributes the caller adds to the element that
// represents a node, without replacing how the node renders.
//
// Everything here is written into a tag, so everything is checked: a name
// must be a plain attribute name and not an event handler, a value is
// escaped. A name the engine already writes on that element is dropped
// (`class` is the exception: it is appended).

import type { Diagnostic } from "../diagnostics";
import { escapeHtml } from "../../renderCore";
import type { RenderableNode } from "./renderContext";

export type NodeAttributes = Record<string, string | number | boolean | null | undefined>;

export interface NodeStylingOptions {
  /** Classes appended to the element of each node of a type. */
  classes?: { [T in RenderableNode["type"]]?: string };
  /** Extra attributes for the element of a node. `true` writes a bare attribute; false, null and undefined write nothing. */
  attributes?: (node: RenderableNode) => NodeAttributes | undefined;
}

export interface NodeStyling {
  classes: Record<string, unknown>;
  attributes: NodeStylingOptions["attributes"];
  /** Null under renderHtml: reports are dropped. */
  diagnostics: Diagnostic[] | null;
}

export interface NodeStyle {
  /** Escaped classes, each preceded by a space; "" when none. */
  cls: string;
  /** Escaped attributes, each preceded by a space; "" when none. */
  attrs: string;
}

export const NO_STYLE: NodeStyle = { cls: "", attrs: "" };

const ATTRIBUTE_NAME = /^[A-Za-z_:][\w:.-]*$/;
const EVENT_HANDLER = /^on/i;

export function createNodeStyling(
  options: NodeStylingOptions | undefined,
  diagnostics: Diagnostic[] | null,
): NodeStyling | undefined {
  const classes = typeof options?.classes === "object" && options.classes !== null ? options.classes : undefined;
  const attributes = typeof options?.attributes === "function" ? options.attributes : undefined;
  if (!classes && !attributes) return undefined;
  return { classes: { ...classes }, attributes, diagnostics };
}

/** ` class="…"` for an element that has no class of its own. */
export function classAttr(style: NodeStyle): string {
  return style.cls === "" ? "" : ` class="${style.cls.slice(1)}"`;
}

/** `reserved`: the attribute names the engine writes itself on this element. */
export function styleOf(styling: NodeStyling, node: RenderableNode, reserved: readonly string[]): NodeStyle {
  let cls = "";
  let attrs = "";
  const typeClass = Object.hasOwn(styling.classes, node.type) ? styling.classes[node.type] : undefined;
  if (typeof typeClass === "string" && typeClass.trim() !== "") cls += ` ${escapeHtml(typeClass.trim())}`;
  for (const [name, value] of callerAttributes(styling, node)) {
    if (value === false || value === null || value === undefined) continue;
    if (name === "class") {
      if (typeof value === "string" && value.trim() !== "") cls += ` ${escapeHtml(value.trim())}`;
    } else if (!ATTRIBUTE_NAME.test(name) || EVENT_HANDLER.test(name) || reserved.includes(name.toLowerCase())) {
      report(styling, "dropped-attribute", "warning", `The attribute "${name}" cannot be added to a ${node.type}, so it was dropped.`, node);
    } else if (value === true) {
      attrs += ` ${name}`;
    } else if (typeof value === "string" || typeof value === "number") {
      attrs += ` ${name}="${escapeHtml(String(value))}"`;
    }
  }
  return cls === "" && attrs === "" ? NO_STYLE : { cls, attrs };
}

function callerAttributes(styling: NodeStyling, node: RenderableNode): [string, unknown][] {
  if (!styling.attributes) return [];
  try {
    const record: unknown = styling.attributes(node);
    return typeof record === "object" && record !== null ? Object.entries(record) : [];
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    report(styling, "render-error", "error", `The attributes function failed on a ${node.type}, so it got no extra attributes: ${detail}`, node);
    return [];
  }
}

function report(styling: NodeStyling, code: string, severity: Diagnostic["severity"], message: string, node: RenderableNode): void {
  if (!styling.diagnostics) return;
  const diagnostic: Diagnostic = { code, severity, message };
  if ("line" in node && node.line !== undefined) diagnostic.line = node.line;
  styling.diagnostics.push(diagnostic);
}
