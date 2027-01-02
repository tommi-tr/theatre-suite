import type { Node as PMNode } from "prosemirror-model";
import { DEFAULT_CHARACTERS_CONFIG, DEFAULT_TITLE_CONFIG, emptyData, newId } from "@theatre-suite/show-files/bardo/defaults";
import { schema } from "./schema";
import { langFields } from "./language";
import type { ScriptLang } from "./types";

export * from "@theatre-suite/show-files/bardo/defaults";

/** A new, empty script: title page, characters, first act and scene, an empty line. */
export function newScriptDoc(chosen: ScriptLang): PMNode {
  const { lang, english } = langFields(chosen);
  const data = { ...emptyData(lang), ...(english ? { english } : {}) };
  const n = schema.nodes;
  return n.doc.create({ data }, [
    n.auto.create({ id: newId("auto"), kind: "title", config: DEFAULT_TITLE_CONFIG }),
    n.auto.create({ id: newId("auto"), kind: "characters", config: DEFAULT_CHARACTERS_CONFIG(lang) }),
    n.act.create({ id: newId("act") }),
    n.scene.create({ id: newId("scene") }),
    n.direction.create({ id: newId("dir") }),
  ]);
}
