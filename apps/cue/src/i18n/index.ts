import type { Dict, Lang } from "@theatre-suite/core";
import { en } from "./en";
import { it } from "./it";
import { itScript } from "./it_script";
import { itCore } from "./it.core";
import { itShow } from "./it_show";
import { itPrepare } from "./it.prepare";
import { itLink } from "./it.link";
import { itScreens } from "./it_screens";
import { itControls } from "./it_controls";
import { itPad } from "./it_pad";

/** The Italian dictionaries, one per group of parts (more files come with the modes). A text must mean the same everywhere. */
export const IT_PARTS: Dict[] = [it, itScript, itCore, itPrepare, itShow, itLink, itScreens, itControls, itPad];

/** Keys are the English texts: English needs only the few keys with a context (see en.ts). */
export const DICTS: Record<Lang, Dict> = { en, it: Object.assign({}, ...IT_PARTS) };
