/** Talks to /api/prove/. The token travels only in the `Authorization` header. */
export class ApiProblem extends Error {
  status: number;
  code: string;
  body: Record<string, unknown>;
  constructor(status: number, code: string, body: Record<string, unknown> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

type What = "status" | "sessions" | "session" | "people" | "links";

type Backend = (what: What, method: string, token: string, body: unknown) => unknown;
let example: Backend | null = null;
/** The page with the example: the calls are answered here in the browser, and nothing leaves it. */
export const answerHere = (f: Backend): void => {
  example = f;
};

export async function api<T>(what: What, method = "GET", token = "", body?: unknown, keepalive = false): Promise<T> {
  if (example) return structuredClone(example(what, method, token, body)) as T;
  let res: Response;
  try {
    res = await fetch(`/api/prove/${what}/`, {
      method,
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      keepalive,
    });
  } catch {
    throw new ApiProblem(0, "offline");
  }
  const data = (await res.json().catch(() => null)) as (Record<string, unknown> & T) | null;
  if (!res.ok || !data) throw new ApiProblem(res.status, String(data?.error ?? "storage"), data ?? {});
  return data;
}

/** The token of this page: after `#`, where browsers never send it. */
export const tokenHere = (): string => location.hash.replace(/^#/, "").trim();

export const pageUrl = (page: "organizza" | "rispondi", token: string, lang: "it" | "en"): string => {
  const root = `${location.origin}${lang === "en" ? "/en" : ""}/prove`;
  return token.startsWith("demo") ? `${root}/esempio/` : `${root}/${page}/#${token}`;
};
