import pkg from "../../package.json";
import { VIDEO_LOGO } from "@theatre-suite/ui";

export const APP_VERSION: string = pkg.version;
export const APP_NAME = `Video ${APP_VERSION}`;

/** Video icon "Fascio" (see 02_design.md): the geometry lives in packages/ui. */
export const LOGO = VIDEO_LOGO;
