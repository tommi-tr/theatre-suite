import { create } from "zustand";
import { api, onEvent } from "../lib/api";
import { appName } from "../lib/apps";
import { tr } from "../i18n";
import { explain } from "../lib/text";
import type { AppsView, InstallProgress, Preferences, RecentFile } from "../lib/types";
import type { Install } from "../lib/view";

export type DialogState =
  | null
  | { kind: "settings" }
  | { kind: "feedback" }
  | { kind: "versions"; app: string }
  | { kind: "install"; app: string; version: string }
  | { kind: "installAll"; items: Install[] }
  | { kind: "uninstall"; app: string };

interface Store {
  preferences: Preferences | null;
  apps: AppsView | null;
  /** Files opened lately in the apps. */
  recent: RecentFile[];
  checking: boolean;
  /** An installation in progress (one at a time). */
  installing: InstallProgress | null;
  /** Updates still waiting their turn after the one in progress. */
  queue: Install[];
  /** The app being removed. */
  removing: string | null;
  dialog: DialogState;
  toast: { message: string; kind: "info" | "error" } | null;

  init: () => Promise<void>;
  savePreferences: (patch: Partial<Preferences>) => Promise<void>;
  setDialog: (d: DialogState) => void;
  showToast: (message: string, kind?: "info" | "error") => void;
  clearToast: () => void;
  /** Looks again at what is installed (no internet). */
  refresh: () => Promise<void>;
  checkUpdates: () => Promise<void>;
  open: (app: string) => Promise<void>;
  openRecent: (file: RecentFile) => Promise<void>;
  showRecentFolder: (file: RecentFile) => Promise<void>;
  /** Installs these one after the other. One that fails does not stop the others. */
  install: (items: Install[]) => Promise<void>;
  uninstall: (app: string) => Promise<void>;
  hold: (app: string, keep: boolean) => Promise<void>;
}

/** Something is being installed, removed or checked: the other actions wait. */
export const isBusy = (s: Pick<Store, "installing" | "removing" | "checking">) => !!s.installing || !!s.removing || s.checking;

export const useStore = create<Store>((set, get) => {
  const fail = (e: unknown) => get().showToast(explain(tr, e), "error");
  const loadRecent = async () => {
    try {
      set({ recent: await api.recentFiles() });
    } catch {
      /* the page simply stays as it was */
    }
  };
  /** The native side decides whether it is time to look for new versions. */
  const lookIfDue = async () => {
    const checked = await api.updatesCheckIfDue();
    if (checked && !isBusy(get())) set({ apps: checked });
  };

  return {
    preferences: null,
    apps: null,
    recent: [],
    checking: false,
    installing: null,
    queue: [],
    removing: null,
    dialog: null,
    toast: null,

    init: async () => {
      set({ preferences: await api.settingsLoad() });
      await onEvent<InstallProgress>("install-progress", (p) => {
        // A late message of an installation already finished must not bring the bar back.
        const cur = get().installing;
        if (cur && cur.app === p.app && cur.version === p.version) set({ installing: p });
      });
      try {
        set({ apps: await api.appsStatus() });
        void loadRecent();
        // The weekly check: only if the person left it on and a week has passed (with the betas on, at every start).
        await lookIfDue();
      } catch (e) {
        fail(e);
      }
    },

    savePreferences: async (patch) => {
      const cur = get().preferences;
      if (!cur) return;
      const preferences = { ...cur, ...patch };
      set({ preferences });
      await api.settingsSave(preferences).catch(fail);
      // The native side decides which versions to show.
      if (patch.betaVersions !== undefined) await get().refresh();
      if (patch.recentShown !== undefined) await loadRecent();
      // The list on this computer may be days old: the betas are looked for now, not at the next start.
      if (patch.betaVersions) await lookIfDue().catch(fail);
    },

    setDialog: (dialog) => set({ dialog }),
    showToast: (message, kind = "info") => set({ toast: { message, kind } }),
    clearToast: () => set({ toast: null }),

    refresh: async () => {
      if (isBusy(get())) return;
      void loadRecent();
      try {
        const apps = await api.appsStatus();
        // The reason of the last failed check stays until the next check.
        if (!isBusy(get())) set((s) => ({ apps: { ...apps, error: s.apps?.error ?? null } }));
      } catch {
        /* the page simply stays as it was */
      }
    },

    checkUpdates: async () => {
      if (isBusy(get())) return;
      set({ checking: true });
      try {
        set({ apps: await api.updatesCheck() });
      } catch (e) {
        fail(e);
      } finally {
        set({ checking: false });
      }
    },

    open: async (app) => {
      get().showToast(tr("Opening {name}…", { name: appName(app) }));
      await api.appLaunch(app).catch((e) => {
        fail(e);
        void get().refresh();
      });
    },

    openRecent: async (file) => {
      get().showToast(tr("Opening {name}…", { name: file.name }));
      await api.appOpenRecent(file.app, file.path).catch((e) => {
        fail(e);
        void get().refresh();
      });
    },

    showRecentFolder: async (file) => {
      await api.recentShowInFolder(file.app, file.path).catch(async (e) => {
        fail(e);
        await loadRecent();
      });
    },


    install: async (items) => {
      if (isBusy(get()) || items.length === 0) return;
      let done = 0;
      try {
        for (let i = 0; i < items.length; i++) {
          const { app, version, keep = false } = items[i];
          set({ queue: items.slice(i + 1), installing: { app, version, step: "download", received: 0, total: 0 } });
          try {
            set({ apps: await api.appInstall(app, version, keep) });
            done++;
            get().showToast(tr("{name} {v} is installed.", { name: appName(app), v: version }));
          } catch (e) {
            get().showToast(`${appName(app)}: ${explain(tr, e)}`, "error");
          }
        }
        if (items.length > 1 && done === items.length) get().showToast(tr("All the updates are installed."));
      } finally {
        set({ installing: null, queue: [] });
        void loadRecent();
      }
    },

    uninstall: async (app) => {
      if (isBusy(get())) return;
      set({ removing: app });
      try {
        set({ apps: await api.appUninstall(app) });
        get().showToast(tr("{name} has been removed.", { name: appName(app) }));
      } catch (e) {
        fail(e);
      } finally {
        set({ removing: null });
        void loadRecent();
      }
    },

    hold: async (app, keep) => {
      try {
        set({ apps: await api.appHold(app, keep) });
      } catch (e) {
        fail(e);
      }
    },
  };
});
