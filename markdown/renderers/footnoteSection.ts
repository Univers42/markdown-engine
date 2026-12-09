// The footnote section of `footnotes: "section"`: definitions leave the flow
// and form one numbered list at the end, in order of first reference;
// references become numbered links, each with a link back.
//
// - An undefined reference keeps its default rendering.
// - A definition nobody references is listed last: content is never lost.
// - A second definition of a label stays where it is, rendered by default.

import type { BlockNode } from "../ast";
import { mapBlocks } from "../mapBlocks";
import { escapeHtml } from "../../renderCore";

type FootnoteDef = Extract<BlockNode, { type: "footnote_def" }>;

interface Note {
  def: FootnoteDef;
  /** Position in the section, from 1; 0 until first referenced. */
  number: number;
  references: number;
}

export interface FootnoteSection {
  /** The tree without the gathered definitions. */
  blocks: BlockNode[];
  /** The link for one reference, or undefined when the label has no definition. */
  reference(label: string): string | undefined;
  /** The section, or "" when the document defines no footnote. Call it last. */
  html(renderBody: (def: FootnoteDef) => string): string;
}

export function gatherFootnotes(blocks: BlockNode[], classPrefix: string): FootnoteSection {
  const notes = new Map<string, Note>();
  const listed: Note[] = [];
  const list = (note: Note): void => { note.number = listed.push(note); };
  const stripped = mapBlocks(blocks, (node) => {
    if (node.type !== "footnote_def" || notes.has(node.label)) return node;
    notes.set(node.label, { def: node, number: 0, references: 0 });
    return null;
  });

  return {
    blocks: stripped,
    reference(label) {
      const note = notes.get(label);
      if (note === undefined) return undefined;
      if (note.number === 0) list(note);
      note.references++;
      return `<sup class="${classPrefix}-footnote-ref"><a id="${referenceId(note.number, note.references)}" href="#fn-${escapeHtml(label)}" role="doc-noteref">[${note.number}]</a></sup>`;
    },
    html(renderBody) {
      if (notes.size === 0) return "";
      // Bodies first: a body may reference a footnote nobody else does, which lists it.
      const bodies: string[] = [];
      const unlisted = notes.values();
      for (let index = 0; ; index++) {
        if (index === listed.length) {
          let next = unlisted.next();
          while (!next.done && next.value.number !== 0) next = unlisted.next();
          if (next.done) break;
          list(next.value);
        }
        bodies.push(renderBody(listed[index].def));
      }
      const items = listed.map((note, index) => {
        const back = backLinks(note, classPrefix);
        return `<li id="fn-${escapeHtml(note.def.label)}">\n${bodies[index]}${back ? `\n${back}` : ""}\n</li>`;
      });
      return `<section class="${classPrefix}-footnotes" role="doc-endnotes" aria-label="Footnotes">\n<ol>\n${items.join("\n")}\n</ol>\n</section>`;
    },
  };
}

// Numbers, never labels: `fnref-1-2` cannot be the first reference of another note.
function referenceId(number: number, reference: number): string {
  return reference === 1 ? `fnref-${number}` : `fnref-${number}-${reference}`;
}

function backLinks(note: Note, classPrefix: string): string {
  const links: string[] = [];
  for (let reference = 1; reference <= note.references; reference++) {
    const id = referenceId(note.number, reference);
    links.push(`<a href="#${id}" class="${classPrefix}-footnote-backref" role="doc-backlink" aria-label="Back to reference ${id.slice(6)}">\u21A9</a>`);
  }
  return links.join(" ");
}
