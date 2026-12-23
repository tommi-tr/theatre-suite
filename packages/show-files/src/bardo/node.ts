/**
 * The document of a script as the shared code sees it: the part of the editor's nodes (ProseMirror) that numbering and
 * lists need. In Bardo it is the editor's document itself; elsewhere `docNode` makes one from the JSON of the file.
 * Positions are counted as the editor does (a block opens and closes with one place each), so both give the same results.
 */
export interface DocMark {
  readonly type: { readonly name: string };
  readonly attrs: { readonly [k: string]: any };
}

export interface DocNode {
  readonly type: { readonly name: string };
  readonly attrs: { readonly [k: string]: any };
  readonly isText: boolean;
  readonly isTextblock: boolean;
  readonly text?: string;
  readonly textContent: string;
  readonly nodeSize: number;
  readonly childCount: number;
  readonly marks: readonly DocMark[];
  forEach(f: (node: DocNode, offset: number, index: number) => void): void;
  descendants(f: (node: DocNode, pos: number) => boolean | void): void;
}

interface JsonNode {
  type?: unknown;
  attrs?: unknown;
  content?: unknown;
  marks?: unknown;
  text?: unknown;
}

const obj = (v: unknown): { [k: string]: any } => (v && typeof v === "object" ? (v as { [k: string]: any }) : {});
const TEXTBLOCKS = new Set(["paragraph", "section", "speech", "direction"]);

export function docNode(json: JsonNode): DocNode {
  const name = typeof json.type === "string" ? json.type : "";
  const isText = name === "text";
  const text = isText ? String(json.text ?? "") : undefined;
  const children = Array.isArray(json.content) ? json.content.filter((c) => c && typeof c === "object").map((c) => docNode(c as JsonNode)) : [];
  const marks = Array.isArray(json.marks) ? json.marks.map((m) => ({ type: { name: String(obj(m).type ?? "") }, attrs: obj(obj(m).attrs) })) : [];
  const isTextblock = TEXTBLOCKS.has(name);
  // Text counts its characters, a single object (a scene, a line break) one place, a block its content and its two ends.
  const inner = children.reduce((n, c) => n + c.nodeSize, 0);
  const node: DocNode = {
    type: { name },
    attrs: obj(json.attrs),
    isText,
    isTextblock,
    text,
    marks,
    childCount: children.length,
    nodeSize: isText ? text!.length : isTextblock || name === "doc" ? inner + 2 : 1,
    textContent: isText ? text! : children.map((c) => c.textContent).join(""),
    forEach(f) {
      let offset = 0;
      children.forEach((c, i) => {
        f(c, offset, i);
        offset += c.nodeSize;
      });
    },
    descendants(f) {
      let pos = 0;
      for (const c of children) {
        const at = pos;
        if (f(c, at) !== false) c.descendants((d, p) => f(d, at + 1 + p));
        pos += c.nodeSize;
      }
    },
  };
  return node;
}
