import { describe, expect, it } from "vitest";
import rust from "../../../../crates/launcher-core/src/apps.rs?raw";
import { APPS } from "./apps";
import { FEEDBACK, feedbackBody, feedbackSubject, techInfo } from "./feedback";
import { fmtDate, plainNotes } from "./format";
import type { AppStatus, AppsView } from "./types";
import { compareVersions, headline, newestVersion, nextSort, sortRecent, updatesOf } from "./view";

const t = (key: string, vars: Record<string, string | number> = {}) => key.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));

const app = (id: string, patch: Partial<AppStatus> = {}): AppStatus => ({ id, name: id, installed: true, version: "1.0.0", status: { state: "upToDate" }, versions: [], held: false, ...patch });
const available = { status: { state: "available" as const, latest: "1.1.0" } };
const view = (apps: AppStatus[], patch: Partial<AppsView> = {}): AppsView => ({ apps, launcher: app("launcher"), checkedAt: 1_700_000_000, error: null, ...patch });

describe("the apps", () => {
  it("are the same in the interface and in the native side", () => {
    const native = [...rust.matchAll(/KnownApp \{ id: "([^"]+)", name: "([^"]+)"/g)].map((m) => [m[1], m[2]]);
    expect(APPS.map((a) => [a.id, a.name]).sort()).toEqual(native.sort());
  });
});

describe("versions", () => {
  it("are compared number by number", () => {
    expect(compareVersions("0.10.0", "0.9.9")).toBeGreaterThan(0);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
    expect(compareVersions("0.9.0", "1.0.0")).toBeLessThan(0);
  });

  it("the newest is the first that can be installed here", () => {
    const v = (version: string, installable: boolean) => ({ version, installable, published: "", notes: "", kept: false, beta: false });
    expect(newestVersion(app("cue", { versions: [v("3.0.0", false), v("2.0.0", true), v("1.0.0", true)] }))).toBe("2.0.0");
    expect(newestVersion(app("cue"))).toBeNull();
  });

  it("the launcher updates last and what is kept is left alone", () => {
    const v = view([app("a", available), app("b", { status: { state: "held", latest: "1.1.0" } }), app("c", available)], { launcher: app("launcher", available) });
    expect(updatesOf(v).map((u) => u.app)).toEqual(["a", "c", "launcher"]);
  });
});

describe("headline", () => {
  const title = (v: AppsView, checking = false) => {
    const h = headline(t, "en", v, checking);
    return [h.tone, h.title];
  };
  it("says how the suite is", () => {
    expect(title(view([app("a")]))).toEqual(["ok", "Everything is up to date"]);
    expect(title(view([app("a", available)]))).toEqual(["new", "1 update available"]);
    expect(title(view([app("a", available), app("b", available)]))).toEqual(["new", "2 updates available"]);
    expect(title(view([app("a", { installed: false, version: null, status: { state: "notInstalled" } })]))).toEqual(["plain", "Install the apps you need"]);
    expect(title(view([app("a")], { checkedAt: 0 }))).toEqual(["plain", "The apps of the suite"]);
    expect(title(view([app("a", available)]), true)).toEqual(["plain", "Looking for new versions…"]);
  });
  it("is calm when the check fails", () => {
    expect(title(view([app("a", available)], { error: "OFFLINE" }))).toEqual(["off", "No internet connection"]);
    expect(title(view([app("a")], { error: "NOT_FOUND" }))).toEqual(["off", "The new versions cannot be checked right now"]);
    expect(headline(t, "en", view([], { error: "OFFLINE" }), false).detail).toContain("work as usual");
  });
});

describe("texts", () => {
  it("release notes lose the marks of Markdown", () => {
    expect(plainNotes("## New\r\n\r\n- **Faster** start\n* see [the guide](https://x.y)\n<!-- hidden -->")).toBe("New\n• Faster start\n• see the guide");
  });
  it("a date that cannot be read is not shown", () => {
    expect(fmtDate(new Date("nonsense"), "it")).toBe("");
  });
  it("feedback carries the message and, if wanted, the versions", () => {
    const tech = techInfo(view([app("Cue"), app("Bardo", { installed: false })]), { version: "0.5.0", os: "windows" });
    expect(tech).toBe("Theatre Suite 0.5.0 · windows\nCue 1.0.0");
    const url = FEEDBACK.url(feedbackSubject("Idea", "Cue"), feedbackBody(" a & b ", tech));
    expect(url.startsWith("https://")).toBe(true);
    expect(new URL(url).searchParams.get("body")).toBe(`a & b\n\n---\n${tech}`);
  });
});

describe("recent files", () => {
  const file = (name: string, app: string, modified: number, size: number) => ({ app, name, folder: "F", path: name, modified, size });
  const files = [file("b10", "cue", 2, 5), file("b9", "bardo", 3, 7), file("A", "video", 1, 9)];
  const names = (column: Parameters<typeof sortRecent>[1], ascending: boolean) => sortRecent(files, column, ascending, "it").map((f) => f.name);

  it("sorts by any column, numbers in names as numbers", () => {
    expect(names("name", true)).toEqual(["A", "b9", "b10"]);
    expect(names("app", true)).toEqual(["b9", "b10", "A"]);
    expect(names("modified", false)).toEqual(["b9", "b10", "A"]);
    expect(names("size", false)).toEqual(["A", "b9", "b10"]);
    // Equal values: the newest first, whichever way the column goes.
    expect(names("folder", true)).toEqual(["b9", "b10", "A"]);
    expect(names("folder", false)).toEqual(["b9", "b10", "A"]);
  });

  it("turns the order round on the sorted column, and starts dates and sizes from the largest", () => {
    expect(nextSort("modified", false, "modified")).toEqual({ recentSort: "modified", recentAscending: true });
    expect(nextSort("modified", false, "name")).toEqual({ recentSort: "name", recentAscending: true });
    expect(nextSort("name", true, "size")).toEqual({ recentSort: "size", recentAscending: false });
  });
});
