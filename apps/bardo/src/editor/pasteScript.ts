import { Fragment, Slice, type Node as PMNode } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { importLines, linesFromHtml, linesFromText, type SourceLine } from "../lib/importer";
import { getData } from "../model/defaults";
import { schema } from "../model/schema";
import type { Character } from "../model/types";
import { currentBlock, findCharacter, fold } from "./commands";

/*
 * Pasting a piece of a script (from Word, a PDF, an e-mail…): the same
 * rules as "Import from Word or text" recognise speeches, stage directions,
 * acts and scenes, and the characters are matched with those of the script.
 * Text that does not look like a script is pasted as before.
 */

/** Lines of the clipboard: from HTML when there is some (italics, centring), else from plain text. */
function clipboardLines(e: ClipboardEvent): SourceLine[] | null {
  const cd = e.clipboardData;
  if (!cd) return null;
  const html = cd.getData("text/html");
  // A copy made inside Bardo already has its structure.
  if (html && /data-pm-slice/.test(html)) return null;
  const text = cd.getData("text/plain");
  if (!text || text.split(/\r\n|\r|\n/).filter((l) => l.trim()).length < 2) return null;
  return html ? linesFromHtml(html) : linesFromText(text);
}

/** Recognises and inserts a pasted script. Returns false when the text is not a script. */
export function pasteScript(view: EditorView, e: ClipboardEvent): boolean {
  const $from = view.state.selection.$from;
  // Inside a speech or a list item of the title pages, a normal paste.
  const block = currentBlock(view.state);
  if (!block || (block.node.type.name !== "direction" && block.node.type.name !== "speech" && block.node.type.name !== "paragraph")) return false;
  const lines = clipboardLines(e);
  if (!lines) return false;
  const res = importLines(lines, "", true);
  const structured = res.body.filter((b) => b.type.name === "speech" || b.type.name === "act" || b.type.name === "scene" || b.type.name === "tableau").length;
  if (structured < 2 && !(structured >= 1 && res.body.length >= 2)) return false;

  // Characters: the ones the script already has are reused, the others are added.
  const tr = view.state.tr;
  const data = getData(tr.doc);
  const imported = getData(res.doc).characters;
  const added: Character[] = [];
  const idMap = new Map<string, { id: string; name: string }>();
  for (const c of imported) {
    const existing = findCharacter(data, c.name) ?? added.find((a) => fold(a.name) === fold(c.name));
    if (existing) {
      idMap.set(c.id, { id: existing.id, name: existing.cue?.trim() || existing.name });
      if (!existing.short && c.short && !added.includes(existing)) existing.short = c.short;
    } else {
      added.push({ ...c, cue: "" });
      idMap.set(c.id, { id: c.id, name: c.name });
    }
  }
  const remap = (n: PMNode): PMNode => {
    if (n.type.name !== "speech") return n;
    const to = idMap.get(n.attrs.speaker as string);
    return to ? n.type.create({ ...n.attrs, speaker: to.id, name: to.name }, n.content, n.marks) : n;
  };
  const nodes = res.body.map(remap);
  if (added.length) tr.setDocAttribute("data", { ...data, characters: [...data.characters, ...added] });

  // In an empty line: the pasted script takes its place; otherwise it goes after the current line.
  const empty = block.node.isTextblock && block.node.content.size === 0;
  const atStart = $from.parentOffset === 0 && $from.depth === 1;
  let at: number;
  if (empty) {
    tr.delete(block.pos, block.pos + block.node.nodeSize);
    at = block.pos;
  } else if (atStart) at = block.pos;
  else at = block.pos + block.node.nodeSize;
  tr.replace(at, at, new Slice(Fragment.from(nodes), 0, 0));
  const end = at + nodes.reduce((a, n) => a + n.nodeSize, 0);
  tr.setSelection(TextSelection.near(tr.doc.resolve(Math.max(0, end - 1)), -1));
  view.dispatch(tr.scrollIntoView().setMeta("paste", true).setMeta("uiEvent", "paste"));
  e.preventDefault();
  void schema;
  return true;
}
