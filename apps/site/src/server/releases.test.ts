import { afterEach, describe, expect, it, vi } from "vitest";
import { kindOf } from "../lib/release-files";
import { Releases, type ReleasesOptions, type SavedReleases } from "./releases";

const REPO = "someone/suite";
const TOKEN = "github_pat_secret";
const SHA = "a".repeat(64);
let nextId = 100;
const asset = (name: string, extra = {}) => ({ id: ++nextId, name, size: 1234, digest: `sha256:${SHA}`, state: "uploaded", url: "https://api.github.com/x", browser_download_url: `https://github.com/${REPO}/releases/download/x/${name}`, ...extra });
const release = (tag_name: string, assets: unknown[], extra = {}) => ({ tag_name, draft: false, prerelease: false, published_at: "2026-12-20T10:00:00Z", body: "Notes", assets, ...extra });

const LIST = [
  release("diaframma-v0.9.0", [asset("Diaframma_0.9.0_x64-setup.exe"), asset("latest.json")]),
  release("diaframma-v0.10.0", [asset("Diaframma_0.10.0_x64-setup.exe"), asset("Diaframma_0.10.0_universal.dmg"), asset("Diaframma_0.10.0_universal.app.tar.gz"), asset("Diaframma-Chrome-extension.zip")]),
  release("diaframma-v0.11.0", [asset("Diaframma_0.11.0_x64-setup.exe")], { draft: true }),
  release("diaframma-v0.12.0", [asset("Diaframma_0.12.0_x64-setup.exe")], { prerelease: true }),
  release("bardo-v0.3.3", [asset("Bardo_0.3.3_x64-setup.exe", { digest: null }), asset("Bardo_0.3.3_arm64-setup.exe")]),
  release("other-v1.0.0", [asset("Other.exe")]),
  release("nightly", [asset("Nightly.exe")]),
];
const saved: SavedReleases = { fetchedAt: "2026-12-01T00:00:00Z", releases: [{ tag: "bardo-v0.3.0", app: "bardo", version: "0.3.0", publishedAt: "2026-11-01T00:00:00Z", assets: [{ name: "Bardo_0.3.0_x64-setup.exe", size: 5, sha256: SHA }] }] };

interface FakeOptions {
  isPrivate?: boolean;
  /** Token GitHub accepts. */
  valid?: string;
  location?: string;
  fail?: () => Response | Promise<Response>;
}

/** A small GitHub: public or private, with the short-lived addresses. */
function github({ isPrivate = false, valid = TOKEN, location = "https://release-assets.githubusercontent.com/x?sig=1", fail }: FakeOptions = {}) {
  const calls: Array<{ url: string; auth: string | null; accept: string | null; redirect?: string }> = [];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    const h = new Headers(init?.headers);
    const url = String(input);
    const auth = h.get("authorization");
    calls.push({ url, auth, accept: h.get("accept"), redirect: init?.redirect });
    if (fail) return fail();
    if (auth && auth !== `Bearer ${valid}`) return Response.json({ message: "Bad credentials" }, { status: 401 });
    if (isPrivate && !auth) return Response.json({ message: "Not Found" }, { status: 404 });
    if (url.includes("/releases/assets/")) return new Response(null, { status: 302, headers: { Location: location } });
    return Response.json(new URL(url).searchParams.get("page") === "1" ? LIST : []);
  }) as typeof fetch;
  return { calls, fetcher };
}

const make = (o: Partial<ReleasesOptions>) => new Releases({ repo: REPO, apps: ["launcher", "diaframma", "bardo"], saved, ...o });
const SITE = "https://suite.test";
const body = async (r: Response) => JSON.parse(await r.text());

afterEach(() => vi.restoreAllMocks());

describe("what a file is", () => {
  it("knows installers, Mac files and extras; ignores the rest", () => {
    expect(kindOf("Cue_0.6.3_x64-setup.exe")).toEqual({ platform: "windows", arch: "x64", kind: "installer" });
    expect(kindOf("Cue_0.6.3_universal.dmg")).toEqual({ platform: "macos", arch: "universal", kind: "dmg" });
    expect(kindOf("Cue_0.6.3_universal.app.tar.gz")).toEqual({ platform: "macos", arch: "universal", kind: "app-archive" });
    expect(kindOf("Diaframma-Chrome-extension.zip")).toEqual({ platform: "any", arch: "any", kind: "extra" });
    for (const n of ["latest.json", "Cue.exe.sig", "../Cue.exe", "a/b.exe", ".exe", ""]) expect(kindOf(n)).toBeNull();
  });
});

describe.each([
  ["public repository, no token", { isPrivate: false }, undefined],
  ["public repository, with token", { isPrivate: false }, TOKEN],
  ["private repository, with token", { isPrivate: true }, TOKEN],
])("%s", (_name, options, token) => {
  it("lists the versions as the launcher expects them", async () => {
    const gh = github(options);
    const res = await make({ fetcher: gh.fetcher, token }).index(SITE);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("stale-while-revalidate");
    const text = await res.text();
    expect(text).not.toContain("browser_download_url");
    expect(text).not.toContain("github.com");
    expect(text).not.toContain(TOKEN);
    const data = JSON.parse(text);
    expect(data).toMatchObject({ format: "theatre.releases", formatVersion: 1 });
    expect(Date.parse(data.generatedAt)).toBeGreaterThan(0);
    expect(Object.keys(data.apps)).toEqual(["diaframma", "bardo"]);
    // Newest first by number (0.10 after 0.9), without drafts, previews, other tags and unknown files.
    expect(data.apps.diaframma.map((r: { version: string }) => r.version)).toEqual(["0.10.0", "0.9.0"]);
    // The beta is apart, where the launchers that do not know betas never look.
    expect(Object.keys(data.betas)).toEqual(["diaframma"]);
    expect(data.betas.diaframma.map((r: { version: string }) => r.version)).toEqual(["0.12.0"]);
    expect(data.apps.diaframma[0].files).toEqual([
      { platform: "windows", arch: "x64", kind: "installer", name: "Diaframma_0.10.0_x64-setup.exe", size: 1234, sha256: SHA, url: `${SITE}/api/download/diaframma-v0.10.0/Diaframma_0.10.0_x64-setup.exe` },
      { platform: "macos", arch: "universal", kind: "dmg", name: "Diaframma_0.10.0_universal.dmg", size: 1234, sha256: SHA, url: `${SITE}/api/download/diaframma-v0.10.0/Diaframma_0.10.0_universal.dmg` },
      { platform: "macos", arch: "universal", kind: "app-archive", name: "Diaframma_0.10.0_universal.app.tar.gz", size: 1234, sha256: SHA, url: `${SITE}/api/download/diaframma-v0.10.0/Diaframma_0.10.0_universal.app.tar.gz` },
      { platform: "any", arch: "any", kind: "extra", name: "Diaframma-Chrome-extension.zip", size: 1234, sha256: SHA, url: `${SITE}/api/download/diaframma-v0.10.0/Diaframma-Chrome-extension.zip` },
    ]);
    // A file without its checksum is not offered.
    expect(data.apps.bardo[0].files.map((f: { name: string; arch: string }) => [f.name, f.arch])).toEqual([["Bardo_0.3.3_arm64-setup.exe", "arm64"]]);
  });

  it("sends a download to the short-lived address, without touching the file", async () => {
    const gh = github(options);
    const res = await make({ fetcher: gh.fetcher, token }).download("diaframma-v0.9.0", "Diaframma_0.9.0_x64-setup.exe");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://release-assets.githubusercontent.com/x?sig=1");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe("");
    const last = gh.calls.at(-1)!;
    expect(last).toMatchObject({ accept: "application/octet-stream", redirect: "manual", auth: token ? `Bearer ${TOKEN}` : null });
    // The token only ever goes to the GitHub API.
    for (const c of gh.calls) expect(c.url.startsWith(`https://api.github.com/repos/${REPO}/`)).toBe(true);
  });

  it("gives only the files of the known releases", async () => {
    const r = make({ fetcher: github(options).fetcher, token });
    const code = async (tag: string, file: string) => {
      const res = await r.download(tag, file);
      return [res.status, (await body(res)).error, res.headers.get("location")];
    };
    expect(await code("diaframma-v0.9.0", "latest.json")).toEqual([404, "unknown_file", null]);
    expect(await code("diaframma-v0.9.0", "Other.exe")).toEqual([404, "unknown_file", null]);
    expect(await code("diaframma-v0.11.0", "Diaframma_0.11.0_x64-setup.exe")).toEqual([404, "unknown_release", null]);
    // A beta can be downloaded: the launcher offers it to who asked for the betas.
    expect((await r.download("diaframma-v0.12.0", "Diaframma_0.12.0_x64-setup.exe")).status).toBe(302);
    expect(await code("other-v1.0.0", "Other.exe")).toEqual([404, "unknown_app", null]);
    for (const tag of ["nightly", "../../x", "diaframma-v1", "diaframma-v0.9.0/.."]) expect((await code(tag, "Nightly.exe"))[0]).toBe(400);
    for (const file of ["../secret", "a/b.exe", "a\r\nX: 1.exe", ""]) expect((await code("diaframma-v0.9.0", file))[0]).toBe(400);
  });
});

describe("when something is wrong", () => {
  it("private repository without a token: a clear error, no list that cannot be downloaded", async () => {
    const r = make({ fetcher: github({ isPrivate: true }).fetcher });
    for (const res of [await r.index(SITE), await r.download("bardo-v0.3.0", "Bardo_0.3.0_x64-setup.exe")]) {
      expect(res.status).toBe(503);
      expect(await body(res)).toEqual({ error: "github_access" });
    }
  });

  it("an expired token: a public repository goes on without it, a private one says so", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const open = make({ fetcher: github({ valid: "another" }).fetcher, token: TOKEN });
    expect((await open.index(SITE)).status).toBe(200);
    expect((await open.download("diaframma-v0.9.0", "Diaframma_0.9.0_x64-setup.exe")).status).toBe(302);
    const shut = make({ fetcher: github({ isPrivate: true, valid: "another" }).fetcher, token: TOKEN });
    expect(await body(await shut.index(SITE))).toEqual({ error: "github_access" });
  });

  it("GitHub busy or silent: the list saved with the site, and the public address for the files", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const busy = () => new Response("{}", { status: 403, headers: { "x-ratelimit-remaining": "0" } });
    const dead = () => Promise.reject(new TypeError("fetch failed"));
    const slow = () => Promise.reject(new DOMException("slow", "TimeoutError"));
    for (const fail of [busy, dead, slow]) {
      const r = make({ fetcher: github({ fail }).fetcher });
      const data = await body(await r.index(SITE));
      expect(data.generatedAt).toBe(saved.fetchedAt);
      expect(data.apps.bardo[0].version).toBe("0.3.0");
      expect((await r.download("bardo-v0.3.0", "Bardo_0.3.0_x64-setup.exe")).headers.get("location")).toBe(`https://github.com/${REPO}/releases/download/bardo-v0.3.0/Bardo_0.3.0_x64-setup.exe`);
      // With a token the repository may be private: better to say "try again" than to send to a page that does not exist.
      expect((await make({ fetcher: github({ fail }).fetcher, token: TOKEN }).download("bardo-v0.3.0", "Bardo_0.3.0_x64-setup.exe")).status).toBe(503);
    }
  });

  it("never sends anyone away from GitHub", async () => {
    for (const location of ["https://evil.example/x", "http://github.com/x", "https://github.com.evil.example/x", "https://evilgithubusercontent.com/x", "https://user@github.com/x", "javascript:alert(1)", ""]) {
      const res = await make({ fetcher: github({ location }).fetcher, token: TOKEN }).download("diaframma-v0.9.0", "Diaframma_0.9.0_x64-setup.exe");
      expect([res.status, res.headers.get("location")]).toEqual([502, null]);
    }
  });

  it("reads GitHub once for many requests, and again after a minute", async () => {
    let now = 1_000_000;
    const gh = github();
    const r = make({ fetcher: gh.fetcher, now: () => now });
    await Promise.all([r.index(SITE), r.index(SITE), r.index(SITE)]);
    await r.index(SITE);
    expect(gh.calls).toHaveLength(1);
    now += 61_000;
    await r.index(SITE);
    expect(gh.calls).toHaveLength(2);
  });
});
