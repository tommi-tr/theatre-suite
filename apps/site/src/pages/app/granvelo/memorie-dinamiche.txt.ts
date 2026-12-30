import { forAI } from "@theatre-suite/light-code";

/** The manual for the artificial intelligences: rules first, then everything, as plain text. */
export const GET = () => new Response(forAI("it"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
