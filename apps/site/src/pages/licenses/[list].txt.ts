import type { APIRoute, GetStaticPaths } from "astro";

// The lists of the third-party parts (tools/licenses/generate.mjs), one for each app and one for the site.
const LISTS = import.meta.glob<string>("../../data/licenses/*.txt", { query: "?raw", import: "default", eager: true });
const name = (path: string) => path.split("/").pop()!.replace(".txt", "");

export const getStaticPaths: GetStaticPaths = () => Object.entries(LISTS).map(([path, text]) => ({ params: { list: name(path) }, props: { text } }));
export const GET: APIRoute = ({ props }) => new Response(props.text, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
