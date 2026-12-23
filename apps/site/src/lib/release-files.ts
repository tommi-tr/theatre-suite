/**
 * What a file of a release is, from its name (docs/suite/12_giro_dicembre_piano.md). The pages, the
 * list for the launcher and the download address all use these rules, so they always agree.
 * A file not recognised here is not offered.
 */
export interface FileKind {
  platform: "windows" | "macos" | "any";
  arch: "x64" | "arm64" | "universal" | "any";
  kind: "installer" | "dmg" | "app-archive" | "extra";
}

/** `launcher-v0.4.5`: one tag for every app and version. */
export const TAG = /^([a-z]+)-v(\d{1,5}\.\d{1,5}\.\d{1,5})$/;

/** Names the build produces: no spaces, no slashes, no leading dot. */
export const FILE_NAME = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,150}$/;

export function kindOf(name: string): FileKind | null {
  if (!FILE_NAME.test(name)) return null;
  const n = name.toLowerCase();
  if (n.endsWith(".exe")) return { platform: "windows", arch: /[_-]arm64[_.-]/.test(n) ? "arm64" : "x64", kind: "installer" };
  if (n.endsWith("_universal.dmg")) return { platform: "macos", arch: "universal", kind: "dmg" };
  if (n.endsWith("_universal.app.tar.gz")) return { platform: "macos", arch: "universal", kind: "app-archive" };
  if (n.endsWith("-chrome-extension.zip")) return { platform: "any", arch: "any", kind: "extra" };
  return null;
}

/** Address of a file on this site. */
export const downloadPath = (tag: string, file: string): string => `/api/download/${tag}/${file}`;

/** Newest version first. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pb[i] - pa[i];
  return 0;
}
