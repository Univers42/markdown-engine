// Tabs without a script: a radio button, its label and a panel per tab. The
// stylesheet puts the labels in one row and shows the panel after the checked
// radio. Arrow keys move between radios natively, so the group is keyboard
// usable as it stands.

import type { BlockNode } from "../ast";
import { parseCodeInfo } from "../codeInfo";

/**
 * The label of each tab of a `:::tabs` block, or null when the block holds
 * anything but `:::tab` blocks and code blocks. A tab is named by its params,
 * a code block by its title, else its language, else its number.
 */
export function tabLabels(children: BlockNode[], paramsOf: (params: string) => string): string[] | null {
  if (children.length === 0) return null;
  const labels: string[] = [];
  for (const child of children) {
    let label: string | undefined;
    if (child.type === "container" && child.kind === "tab") label = paramsOf(child.params ?? "");
    else if (child.type === "code_block") label = parseCodeInfo(child.meta, child.lang).title ?? child.lang;
    else return null;
    labels.push(label?.trim() || `Tab ${labels.length + 1}`);
  }
  return labels;
}

/** One group: `panels[i]` is the HTML of tab i, `labels[i]` its escaped name. */
export function renderTabGroup(open: string, group: number, labels: string[], panels: string[]): string {
  let html = open;
  for (let index = 0; index < labels.length; index++) {
    const id = `md-tabs-${group}-${index + 1}`;
    const checked = index === 0 ? " checked" : "";
    html += `<input type="radio" class="md-tab-input" name="md-tabs-${group}" id="${id}"${checked}>\n`;
    html += `<label for="${id}">${labels[index]}</label>\n`;
    html += `<div class="md-tab-panel">\n${panels[index]}\n</div>\n`;
  }
  return `${html}</div>`;
}
