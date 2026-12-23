type T = (key: string) => string;

/** A message of the native side in the language of the interface; the code of the system, if there is one, stays at the end. */
export function nativeText(t: T, e: unknown): string {
  const m = /^(.*?)( \(code [^)]*\))?$/s.exec(String(e))!;
  return t(m[1]) + (m[2] ?? "");
}
