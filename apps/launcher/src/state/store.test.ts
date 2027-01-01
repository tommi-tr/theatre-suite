import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppsView, InstallProgress } from "../lib/types";

const { api, events } = vi.hoisted(() => ({
  events: {} as Record<string, (p: unknown) => void>,
  api: { settingsLoad: vi.fn(), settingsSave: vi.fn(), appsStatus: vi.fn(), appLaunch: vi.fn(), appInstall: vi.fn(), appUninstall: vi.fn(), appHold: vi.fn(), updatesCheck: vi.fn(), updatesCheckIfDue: vi.fn() },
}));
vi.mock("../lib/api", () => ({
  api,
  onEvent: async (name: string, cb: (p: unknown) => void) => {
    events[name] = cb;
    return () => {};
  },
}));

import { useStore } from "./store";

const view = (checkedAt: number, error: string | null = null): AppsView => ({
  apps: [],
  launcher: { id: "launcher", name: "Theatre Suite", installed: true, version: "0.5.0", status: { state: "upToDate" }, versions: [], held: false },
  checkedAt,
  error,
});
const s = () => useStore.getState();
const initial = s();

beforeEach(() => {
  vi.resetAllMocks();
  useStore.setState(initial, true);
  api.settingsLoad.mockResolvedValue({ language: "it", theme: "dark", weeklyCheck: true, updateNoticeSeen: true, betaVersions: false, recentShown: 6, recentSort: "modified", recentAscending: false });
  api.settingsSave.mockResolvedValue(undefined);
  api.appsStatus.mockResolvedValue(view(1));
  api.updatesCheckIfDue.mockResolvedValue(null);
  api.updatesCheck.mockResolvedValue(view(9));
  api.appInstall.mockResolvedValue(view(2));
});

describe("start", () => {
  it("shows what is known, then the weekly check if it was due", async () => {
    await s().init();
    expect(s().apps?.checkedAt).toBe(1);
    api.updatesCheckIfDue.mockResolvedValue(view(5));
    await s().init();
    expect(s().apps?.checkedAt).toBe(5);
  });

  it("a failed weekly check opens no error window", async () => {
    api.updatesCheckIfDue.mockResolvedValue(view(1, "OFFLINE"));
    await s().init();
    expect(s().toast).toBeNull();
    expect(s().apps?.error).toBe("OFFLINE");
  });
});

describe("beta versions", () => {
  it("turning them on shows them at once; the other settings do not look again", async () => {
    await s().init();
    api.appsStatus.mockClear();
    await s().savePreferences({ theme: "light" });
    expect(api.appsStatus).not.toHaveBeenCalled();
    await s().savePreferences({ betaVersions: true });
    expect(api.settingsSave).toHaveBeenLastCalledWith(expect.objectContaining({ betaVersions: true, theme: "light" }));
    expect(api.appsStatus).toHaveBeenCalledTimes(1);
  });

  it("turning them on looks for the new ones too, turning them off does not", async () => {
    await s().init();
    api.updatesCheckIfDue.mockClear();
    api.updatesCheckIfDue.mockResolvedValue(view(7));
    await s().savePreferences({ betaVersions: false });
    expect(api.updatesCheckIfDue).not.toHaveBeenCalled();
    await s().savePreferences({ betaVersions: true });
    expect(s().apps?.checkedAt).toBe(7);
  });
});

describe("installing", () => {
  const items = [{ app: "bardo", version: "1.0.0" }, { app: "cue", version: "2.0.0", keep: true }, { app: "launcher", version: "3.0.0" }];

  it("goes one at a time, in order", async () => {
    const seen: string[] = [];
    api.appInstall.mockImplementation(async (app: string) => {
      seen.push(`${s().installing?.app}:${s().queue.map((q) => q.app).join()}`);
      expect(s().installing?.app).toBe(app);
      return view(2);
    });
    await s().install(items);
    expect(seen).toEqual(["bardo:cue,launcher", "cue:launcher", "launcher:"]);
    expect(api.appInstall.mock.calls).toEqual([["bardo", "1.0.0", false], ["cue", "2.0.0", true], ["launcher", "3.0.0", false]]);
    expect([s().installing, s().queue]).toEqual([null, []]);
  });

  it("goes on when one fails, and says which one in Italian", async () => {
    api.appInstall.mockRejectedValueOnce("The installer could not be started");
    await s().install(items);
    expect(api.appInstall).toHaveBeenCalledTimes(3);
    api.appInstall.mockRejectedValueOnce("OFFLINE");
    await s().install([items[0]]);
    expect(s().toast).toEqual({ message: "Bardo: Nessuna connessione: controlla internet e riprova.", kind: "error" });
    expect(s().installing).toBeNull();
  });

  it("nothing else starts in the meantime", async () => {
    let finish = (_: AppsView) => {};
    api.appInstall.mockReturnValue(new Promise<AppsView>((r) => (finish = r)));
    const first = s().install([items[0]]);
    await s().install([items[1]]);
    await s().checkUpdates();
    await s().uninstall("cue");
    await s().refresh();
    expect(api.appInstall).toHaveBeenCalledTimes(1);
    for (const f of [api.updatesCheck, api.appUninstall, api.appsStatus]) expect(f).not.toHaveBeenCalled();
    finish(view(3));
    await first;
    expect(s().apps?.checkedAt).toBe(3);
  });

  it("a late progress message does not bring the bar back", async () => {
    await s().init();
    const p: InstallProgress = { app: "bardo", version: "1.0.0", step: "download", received: 1, total: 2 };
    events["install-progress"](p);
    expect(s().installing).toBeNull();
    useStore.setState({ installing: { ...p, received: 0 } });
    events["install-progress"](p);
    expect(s().installing?.received).toBe(1);
  });
});

describe("the rest", () => {
  it("looking again at the programs keeps the reason of the failed check", async () => {
    useStore.setState({ apps: view(1, "OFFLINE") });
    await s().refresh();
    expect(s().apps?.error).toBe("OFFLINE");
    await s().checkUpdates();
    expect([s().apps?.error, s().apps?.checkedAt, s().checking]).toEqual([null, 9, false]);
  });

  it("an app that is gone is said, and the page is looked at again", async () => {
    api.appLaunch.mockRejectedValue("The app is not installed any more");
    await s().open("cue");
    expect(s().toast?.kind).toBe("error");
    expect(api.appsStatus).toHaveBeenCalled();
  });

  it("preferences are saved whole", async () => {
    await s().init();
    await s().savePreferences({ theme: "light" });
    expect(api.settingsSave).toHaveBeenCalledWith({ language: "it", theme: "light", weeklyCheck: true, updateNoticeSeen: true, betaVersions: false, recentShown: 6, recentSort: "modified", recentAscending: false });
  });
});
