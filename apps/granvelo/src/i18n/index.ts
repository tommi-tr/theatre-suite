import type { Dict, Lang } from "@theatre-suite/core";
import { en } from "./en";
import { it } from "./it";
import { itSetup } from "./it_setup";
import { itDmx } from "./it_dmx";
import { itCheck } from "./it_check";
import { itStage } from "./it_stage";
import { itDesk } from "./it_desk";
import { itShow } from "./it_show";
import { itPrint } from "./it_print";
import { itV07 } from "./it_v07";
import { itV08 } from "./it_v08";
import { itV09 } from "./it_v09";
import { itV10 } from "./it_v10";
import { itV11 } from "./it_v11";
import { itV12 } from "./it_v12";
import { itV13 } from "./it_v13";
import { itV14 } from "./it_v14";
import { itV15 } from "./it_v15";

/** The Italian dictionaries, one per group of parts. A text must mean the same everywhere it is used. */
export const IT_PARTS: Dict[] = [it, itSetup, itDmx, itCheck, itStage, itDesk, itShow, itPrint, itV07, itV08, itV09, itV10, itV11, itV12, itV13, itV14, itV15];

/** Keys are the English texts: English needs only the few keys with a context (see en.ts). */
export const DICTS: Record<Lang, Dict> = { en, it: Object.assign({}, ...IT_PARTS) };
