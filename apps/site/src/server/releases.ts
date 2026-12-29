/**
 * The versions of the apps, read from the GitHub releases of the repository, and their files.
 *
 * It works the same with a public and with a private repository: with a private one the optional
 * token `GITHUB_RELEASES_TOKEN` (read only, contents of this repository only) opens the door. The
 * files never pass through this site: GitHub gives a short-lived address and the visitor is sent
 * there.
 */
import { compareVersions, downloadPath, FILE_NAME, kindOf, TAG, type FileKind } from "../lib/release-files";
import { ApiError, failure, json, redirect } from "./http";

export interface ReleaseFile extends FileKind {
  name: string;
  size: number;
  sha256: string;
  /** Id of the file for GitHub; 0 when it comes from the list saved with the site. */
  id: number;
}

export interface KnownRelease {
  tag: string;
  app: string;
  version: string;
  published: string;
  notes: string;
  files: ReleaseFile[];
  /** A version to try (a "pre-release" on GitHub): only for who asks for them in the launcher, never on the pages. */
  beta: boolean;
}

/** The list written by scripts/fetch-releases.mjs when the site is built. */
export interface SavedReleases {
  fetchedAt: string;
  releases: Array<{ tag: string; app: string; version: string; publishedAt: string; notes?: string; assets: Array<{ name: string; size: number; sha256?: string }> }>;
}

export interface ReleasesOptions {
  repo: string;
  apps: string[];
  saved: SavedReleases;
  token?: string;
  fetcher?: typeof fetch;
  now?: () => number;
}

const API = "https://api.github.com";
const PAGES = 10;
const FRESH_MS = 60_000;
/** Only these may be the destination of a download. */
const isGitHub = (host: string) => host === "github.com" || host.endsWith(".githubusercontent.com");

interface RawAsset {
  id?: unknown;
  name?: unknown;
  size?: unknown;
  digest?: unknown;
  state?: unknown;
}
interface RawRelease {
  tag_name?: unknown;
  draft?: unknown;
  prerelease?: unknown;
  published_at?: unknown;
  body?: unknown;
  assets?: unknown;
}

export class Releases {
  private o: Required<Pick<ReleasesOptions, "fetcher" | "now">> & ReleasesOptions;
  private cache: { at: number; list: KnownRelease[] } | null = null;
  private running: Promise<KnownRelease[]> | null = null;
  /** Set when GitHub refuses the token (expired, deleted): a public repository keeps working without it. */
  private tokenRefused = false;

  constructor(options: ReleasesOptions) {
    this.o = { fetcher: (...a) => fetch(...a), now: Date.now, ...options };
  }

  private async github(path: string, accept: string, ms: number, redirect: RequestRedirect = "error"): Promise<Response> {
    const token = this.tokenRefused ? "" : this.o.token;
    const headers: Record<string, string> = { Accept: accept, "User-Agent": "theatre-suite-site", "X-GitHub-Api-Version": "2022-11-28" };
    if (token) headers.Authorization = `Bearer ${token}`;
    let res: Response;
    try {
      res = await this.o.fetcher(`${API}/repos/${this.o.repo}${path}`, { headers, redirect, signal: AbortSignal.timeout(ms) });
    } catch (e) {
      throw (e as Error).name === "TimeoutError" ? new ApiError(504, "github_timeout") : new ApiError(502, "github_unreachable");
    }
    if (res.status === 401 && token) {
      this.tokenRefused = true;
      console.warn("[releases] GitHub refuses GITHUB_RELEASES_TOKEN: it has probably expired");
      return this.github(path, accept, ms, redirect);
    }
    return res;
  }

  private problem(res: Response): ApiError {
    if (res.status === 429 || (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0")) return new ApiError(503, "github_busy", {}, { "Retry-After": "300" });
    // A private repository answers "not found" to whoever has no key.
    if (res.status === 401 || res.status === 403 || res.status === 404) return new ApiError(503, "github_access");
    return new ApiError(502, "github_error");
  }

  private parse(r: RawRelease): KnownRelease | null {
    const m = typeof r.tag_name === "string" ? TAG.exec(r.tag_name) : null;
    if (!m || r.draft !== false || typeof r.prerelease !== "boolean" || !this.o.apps.includes(m[1])) return null;
    const files: ReleaseFile[] = [];
    for (const a of Array.isArray(r.assets) ? (r.assets as RawAsset[]) : []) {
      if (typeof a.name !== "string" || typeof a.id !== "number" || (a.state !== undefined && a.state !== "uploaded")) continue;
      const kind = kindOf(a.name);
      const sha = typeof a.digest === "string" ? /^sha256:([0-9a-f]{64})$/.exec(a.digest) : null;
      // Without its checksum the launcher could not install it: better not to offer it.
      if (kind && sha) files.push({ ...kind, name: a.name, size: Number(a.size) || 0, sha256: sha[1], id: a.id });
    }
    return { tag: m[0], app: m[1], version: m[2], published: typeof r.published_at === "string" ? r.published_at : "", notes: typeof r.body === "string" ? r.body.slice(0, 10_000) : "", files, beta: r.prerelease };
  }

  private async fetchAll(): Promise<KnownRelease[]> {
    const out: KnownRelease[] = [];
    for (let page = 1; page <= PAGES; page++) {
      const res = await this.github(`/releases?per_page=100&page=${page}`, "application/vnd.github+json", 8000);
      if (!res.ok) throw this.problem(res);
      const batch: unknown = await res.json().catch(() => null);
      if (!Array.isArray(batch)) throw new ApiError(502, "github_error");
      for (const r of batch as RawRelease[]) {
        const known = this.parse(r);
        if (known) out.push(known);
      }
      if (batch.length < 100) break;
    }
    return out;
  }

  /** The list, at most one minute old; requests arriving together share the same reading. */
  private async list(): Promise<KnownRelease[]> {
    if (this.cache && this.o.now() - this.cache.at < FRESH_MS) return this.cache.list;
    this.running ??= this.fetchAll()
      .then((list) => {
        this.cache = { at: this.o.now(), list };
        return list;
      })
      .finally(() => {
        this.running = null;
      });
    return this.running;
  }

  private savedList(): KnownRelease[] {
    return this.o.saved.releases
      .filter((r) => this.o.apps.includes(r.app))
      .map((r) => ({
        tag: r.tag,
        app: r.app,
        version: r.version,
        published: r.publishedAt,
        notes: r.notes ?? "",
        beta: false,
        files: r.assets.flatMap((a) => {
          const kind = kindOf(a.name);
          return kind && a.sha256 ? [{ ...kind, name: a.name, size: a.size, sha256: a.sha256, id: 0 }] : [];
        }),
      }));
  }

  /**
   * The list, or the best known one if GitHub is slow or busy for a moment: the previous reading,
   * then the one saved with the site. If instead GitHub closes the door (private repository without
   * a valid token) the answer is an error, because the downloads would not work either.
   */
  private async listOrSaved(): Promise<{ list: KnownRelease[]; at: string; source: "github" | "saved" }> {
    try {
      const list = await this.list();
      return { list, at: new Date(this.cache?.at ?? this.o.now()).toISOString(), source: "github" };
    } catch (e) {
      if (!(e instanceof ApiError) || e.code === "github_access") throw e;
      console.warn(`[releases] ${e.code}`);
      if (this.cache) return { list: this.cache.list, at: new Date(this.cache.at).toISOString(), source: "saved" };
      return { list: this.savedList(), at: this.o.saved.fetchedAt, source: "saved" };
    }
  }

  /** GET /api/releases.json */
  async index(origin: string): Promise<Response> {
    try {
      const { list, at, source } = await this.listOrSaved();
      // The betas have a list of their own: launchers up to 0.5 would offer them to everybody.
      const pick = (beta: boolean) => {
        const apps: Record<string, unknown[]> = {};
        for (const app of this.o.apps) {
          const mine = list.filter((r) => r.app === app && r.beta === beta && r.files.length > 0).sort((a, b) => compareVersions(a.version, b.version));
          if (!mine.length) continue;
          apps[app] = mine.map((r) => ({
            version: r.version,
            published: r.published,
            notes: r.notes,
            files: r.files.map((f) => ({ platform: f.platform, arch: f.arch, kind: f.kind, name: f.name, size: f.size, sha256: f.sha256, url: `${origin}${downloadPath(r.tag, f.name)}` })),
          }));
        }
        return apps;
      };
      // Five minutes in the cache of Vercel; then the old list is served while the new one is read.
      const cache = source === "github" ? "public, max-age=60, s-maxage=300, stale-while-revalidate=86400" : "public, max-age=30, s-maxage=60";
      return json({ format: "theatre.releases", formatVersion: 1, generatedAt: at, apps: pick(false), betas: pick(true) }, 200, { "Cache-Control": cache, "Access-Control-Allow-Origin": "*" });
    } catch (e) {
      return this.answer(e);
    }
  }

  /** GET /api/download/<tag>/<file> */
  async download(tag: string, name: string): Promise<Response> {
    try {
      const m = TAG.exec(tag);
      if (!m || !FILE_NAME.test(name)) throw new ApiError(400, "bad_request");
      if (!this.o.apps.includes(m[1])) throw new ApiError(404, "unknown_app");
      const { list } = await this.listOrSaved();
      const release = list.find((r) => r.tag === tag);
      if (!release) throw new ApiError(404, "unknown_release");
      const file = release.files.find((f) => f.name === name);
      if (!file) throw new ApiError(404, "unknown_file");
      if (file.id) {
        try {
          return redirect(await this.temporaryAddress(file.id));
        } catch (e) {
          // With a token the repository may be private: no other way. Without, the public address is as good.
          if (!(e instanceof ApiError) || this.hasToken() || e.code === "github_access") throw e;
        }
      } else if (this.hasToken()) throw new ApiError(503, "github_busy", {}, { "Retry-After": "60" });
      return redirect(`https://github.com/${this.o.repo}/releases/download/${tag}/${name}`);
    } catch (e) {
      return this.answer(e);
    }
  }

  private hasToken(): boolean {
    return !!this.o.token && !this.tokenRefused;
  }

  private async temporaryAddress(id: number): Promise<string> {
    const res = await this.github(`/releases/assets/${id}`, "application/octet-stream", 8000, "manual");
    // The answer is only an address: the body, if there is one, is not read.
    await res.body?.cancel();
    if (res.status === 200) throw new ApiError(502, "github_error");
    if (res.status < 300 || res.status >= 400) throw this.problem(res);
    const to = URL.parse(res.headers.get("location") ?? "");
    if (!to || to.protocol !== "https:" || to.port !== "" || to.username !== "" || !isGitHub(to.hostname)) throw new ApiError(502, "github_error");
    return to.href;
  }

  private answer(e: unknown): Response {
    if (e instanceof ApiError) return failure(e);
    console.error(`[releases] ${e instanceof Error ? e.name : "error"}`);
    return failure(new ApiError(500, "error"));
  }
}
