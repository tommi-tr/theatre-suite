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

export async function api<T>(what: What, method = "GET", token = "", body?: unknown, keepalive = false): Promise<T> {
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

export const pageUrl = (page: "organizza" | "rispondi", token: string, lang: "it" | "en"): string => `${location.origin}${lang === "en" ? "/en" : ""}/prove/${page}/#${token}`;
