import text from "@theatre-suite/ui/licenses/fonts.txt?raw";

// The licence of the typefaces travels with every copy of them: here, and beside each installed app.
export const GET = () => new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
