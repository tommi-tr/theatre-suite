/** The list of the third-party parts, the same file installed with the app (tools/licenses/generate.mjs). Read only when asked. */
export const licenses = (): Promise<string> => import("../../src-tauri/licenses/third-party.txt?raw").then((m) => m.default);
