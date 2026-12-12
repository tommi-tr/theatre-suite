import type { EditorView } from "prosemirror-view";
import { getData } from "../model/defaults";
import { normalizeFormat, PRESETS, type FormatModel, type StyleKey, type TextStyle, type CatStyle } from "./model";

/** Changes the format of the script; the first change turns a model into "Personalizzato". */
export function updateFormat(view: EditorView, fn: (f: FormatModel) => FormatModel, customName: string) {
  const data = getData(view.state.doc);
  const next = fn(data.format);
  const custom = { ...next, custom: true, name: customName };
  view.dispatch(view.state.tr.setDocAttribute("data", { ...data, format: custom }));
}

export function setStyle(view: EditorView, key: StyleKey, patch: Partial<TextStyle>, customName: string) {
  updateFormat(view, (f) => ({ ...f, styles: { ...f.styles, [key]: { ...f.styles[key], ...patch } } }), customName);
}

export function setCatStyle(view: EditorView, cat: string, patch: Partial<CatStyle>, customName: string) {
  updateFormat(view, (f) => ({ ...f, cats: { ...f.cats, [cat]: { ...(f.cats[cat] ?? { caps: "normal", italic: false, bold: false }), ...patch } } }), customName);
}

/** Uses a model as it is (not customised). The watermark belongs to the script and is kept. */
export function applyModel(view: EditorView, model: FormatModel) {
  const data = getData(view.state.doc);
  const format: FormatModel = { ...normalizeFormat(structuredClone(model)), custom: false, watermark: data.format.watermark };
  view.dispatch(view.state.tr.setDocAttribute("data", { ...data, format }));
}

/** The model this format started from, as it is in Bardo (a preset or a saved model); Classico if it is gone. */
export function baseModel(f: FormatModel, userModels: FormatModel[]): FormatModel {
  const preset = PRESETS.find((p) => p.id === f.base);
  if (preset) return normalizeFormat(preset.make());
  const saved = userModels.find((u) => u.base === f.base);
  return normalizeFormat(structuredClone(saved ?? PRESETS[0].make()));
}

/** Comparable part of a format: everything but its name, the "customised" flag and the watermark. */
function essence(f: FormatModel): string {
  const { name: _n, custom: _c, watermark: _w, ...rest } = normalizeFormat(structuredClone(f));
  return JSON.stringify(rest);
}

/**
 * Puts part of the format back as in its model ("Ripristina predefiniti").
 * When nothing is left changed, the format is the model again, not "Personalizzato".
 */
export function resetFormat(view: EditorView, userModels: FormatModel[], pick: (f: FormatModel, base: FormatModel) => FormatModel, customName: string) {
  const data = getData(view.state.doc);
  const base = baseModel(data.format, userModels);
  const next = pick(data.format, base);
  const clean = essence(next) === essence(base);
  const format = clean ? { ...next, custom: false, name: base.name } : { ...next, custom: true, name: customName };
  view.dispatch(view.state.tr.setDocAttribute("data", { ...data, format }));
}

/** True if this part of the format differs from its model. */
export function differsFromBase(f: FormatModel, userModels: FormatModel[], part: (f: FormatModel) => unknown): boolean {
  const base = baseModel(f, userModels);
  return JSON.stringify(part(normalizeFormat(structuredClone(f)))) !== JSON.stringify(part(base));
}
