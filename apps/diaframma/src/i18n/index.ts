import type { Dict, Lang } from "@theatre-suite/core";
import { it } from "./it";
import { enMac, itMac } from "./mac";

/** Keys are the English texts: English needs a dictionary only for the texts that change on a Mac. */
export const DICTS: Record<Lang, Dict> = { en: enMac, it: { ...it, ...itMac } };
