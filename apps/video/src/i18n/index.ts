import type { Dict, Lang } from "@theatre-suite/core";
import { en } from "./en";
import { it } from "./it";

/** Keys are the English texts: English needs only the few keys with a context (see en.ts). */
export const DICTS: Record<Lang, Dict> = { en, it };
