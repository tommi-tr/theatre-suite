import type { TFunc } from "@theatre-suite/core";

/** "1 update" / "3 updates": two dictionary entries, one with {n}. */
export function plural(t: TFunc, n: number, one: string, many: string): string {
  return n === 1 ? t(one) : t(many, { n });
}

/** Native errors are plain English sentences or a code (`net::codes`): this gives a sentence the person can act on. */
export function explain(t: TFunc, e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  switch (msg) {
    case "OFFLINE": return t("No connection: check the internet and try again.");
    case "NOT_FOUND": case "SERVER": case "BAD_LIST": return t("The service of the versions does not answer right now: try again later.");
    default: return t(msg);
  }
}
