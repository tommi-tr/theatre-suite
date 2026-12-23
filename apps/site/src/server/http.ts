/** Small helpers for the on-demand addresses of the site (`/api/…`). */

export class ApiError extends Error {
  status: number;
  code: string;
  extra: Record<string, unknown>;
  headers: Record<string, string>;
  constructor(status: number, code: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
    this.headers = headers;
  }
}

const COMMON = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...COMMON, ...headers } });
}

export function failure(e: ApiError): Response {
  return json({ error: e.code, ...e.extra }, e.status, e.headers);
}

export const redirect = (to: string, headers: Record<string, string> = {}): Response => new Response(null, { status: 302, headers: { Location: to, "Cache-Control": "no-store", ...COMMON, ...headers } });

/** Reads a JSON body without ever keeping more than `max` bytes. */
export async function readJson(request: Request, max: number): Promise<Record<string, unknown>> {
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) throw new ApiError(415, "json_only");
  if (Number(request.headers.get("content-length") ?? 0) > max) throw new ApiError(413, "too_large");
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw new ApiError(413, "too_large");
    }
    chunks.push(value);
  }
  try {
    const body: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)));
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // falls through: the same answer for every body that is not a JSON object
  }
  throw new ApiError(400, "bad_request");
}
