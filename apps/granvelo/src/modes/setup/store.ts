import { create } from "zustand";
import type { GranveloDoc, Id } from "../../model/types";
import { useDoc } from "../../store/doc";
import type { NumberingState } from "./numbering";
import type { StageCamera } from "../../stage/types";

/** What the centre of Indirizzi shows: the map of the 512 DMX addresses, or the light plot. */
export type AddressCentre = "map" | "plot";
/** The tools above the stage in Luci. */
export type StageTool = "move" | "aim";

/** State of Palco, Luci and Indirizzi that is not part of the document (and not shared with other modes). */
interface SetupStore {
  /** The "add lights" dialog is open. */
  addOpen: boolean;
  /** Light being renamed in the list. */
  renamingId: Id | null;
  /** Truss selected in Palco (its editor is open in the column). Truss, piece and point: one at a time. */
  editingTrussId: Id | null;
  /** "Numera a clic" is running (null = not). */
  numbering: NumberingState | null;
  /** Where the next "Numera a clic" starts, before it is started: asked in a small popover. */
  numberingAsk: boolean;
  centre: AddressCentre;
  /** The address map was opened from a light on the light plot: it offers the way back. */
  fromPlot: boolean;
  tool: StageTool;
  camera: StageCamera;
  /** Scenery piece selected in Palco. */
  sceneryId: Id | null;
  /** Memory whose scenery is shown and edited in Palco; null = every piece where it was built. */
  sceneryMemoryId: Id | null;
  /** Point of the stage selected in Palco. */
  pointId: Id | null;
  /** What the last move of a point (or a calibration) recalculated. */
  pointNews: { text: string; warn: boolean; doc: GranveloDoc } | null;
  /** Moving head being calibrated, and the ones to do after it. */
  headId: Id | null;
  headQueue: Id[];
  setPointId: (id: Id | null) => void;
  setPointNews: (n: { text: string; warn: boolean; doc: GranveloDoc } | null) => void;
  openHead: (id: Id | null, then?: Id[]) => void;
  setAddOpen: (v: boolean) => void;
  setCentre: (c: AddressCentre, fromPlot?: boolean) => void;
  setTool: (t: StageTool) => void;
  setCamera: (c: StageCamera) => void;
  setSceneryId: (id: Id | null) => void;
  setSceneryMemoryId: (id: Id | null) => void;
  setRenaming: (id: Id | null) => void;
  setEditingTruss: (id: Id | null) => void;
  setNumbering: (s: NumberingState | null) => void;
  setNumberingAsk: (v: boolean) => void;
}

export const useSetup = create<SetupStore>((set) => ({
  addOpen: false,
  renamingId: null,
  editingTrussId: null,
  numbering: null,
  numberingAsk: false,
  centre: "map",
  fromPlot: false,
  tool: "move",
  camera: "perspective",
  sceneryId: null,
  sceneryMemoryId: null,
  pointId: null,
  pointNews: null,
  headId: null,
  headQueue: [],
  setPointId: (pointId) => set(pointId ? { pointId, sceneryId: null, editingTrussId: null } : { pointId }),
  setPointNews: (pointNews) => set({ pointNews }),
  openHead: (headId, headQueue = []) => set({ headId, headQueue }),
  setAddOpen: (addOpen) => set({ addOpen }),
  setCentre: (centre, fromPlot = false) => set({ centre, fromPlot }),
  setTool: (tool) => set({ tool }),
  setCamera: (camera) => set({ camera }),
  setSceneryId: (sceneryId) => set(sceneryId ? { sceneryId, pointId: null, editingTrussId: null } : { sceneryId }),
  setSceneryMemoryId: (sceneryMemoryId) => set({ sceneryMemoryId }),
  setRenaming: (renamingId) => set({ renamingId }),
  setEditingTruss: (editingTrussId) => set(editingTrussId ? { editingTrussId, sceneryId: null, pointId: null } : { editingTrussId }),
  setNumbering: (numbering) => set({ numbering }),
  setNumberingAsk: (numberingAsk) => set({ numberingAsk }),
}));

/**
 * The document that "Numera a clic" itself produced last. If the document becomes anything else (undo from the top
 * bar, an edit elsewhere) the run ends, so the bar never says something untrue.
 */
export const numberingGuard: { doc: unknown } = { doc: null };

/** Starts a run at `start`. */
export function beginNumbering(start: NumberingState) {
  numberingGuard.doc = useDoc.getState().doc;
  useSetup.getState().setNumbering(start);
  useSetup.getState().setNumberingAsk(false);
}

/** One step of the run: the document goes through the store (one undo step) and the state moves on. */
export function commitNumbering(doc: GranveloDoc, state: NumberingState) {
  numberingGuard.doc = doc;
  useDoc.getState().change(() => doc);
  useSetup.getState().setNumbering(state);
}
