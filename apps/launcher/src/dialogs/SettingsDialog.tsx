import { useEffect, useState } from "react";
import { LANGS, useT } from "@theatre-suite/core";
import { Dialog, Segmented, SettingsFooter, SettingsRow, Switch } from "@theatre-suite/ui";
import { api } from "../lib/api";
import { licenses } from "../lib/licenses";
import type { Preferences } from "../lib/types";
import { useStore } from "../state/store";
import { closeDialog } from "./closeDialog";

export function SettingsDialog() {
  const t = useT();
  const prefs = useStore((s) => s.preferences)!;
  const save = useStore.getState().savePreferences;
  const [version, setVersion] = useState("");
  useEffect(() => {
    void api.appInfo().then((i) => setVersion(i.version)).catch(() => {});
  }, []);

  return (
    <Dialog
      title={t("Settings")}
      icon="settings"
      width={580}
      closeLabel={t("Close")}
      onClose={closeDialog}
      footer={<SettingsFooter text={version ? `Theatre Suite ${version}` : ""} doneLabel={t("Done")} onDone={closeDialog} licenses={licenses} />}
    >
      <SettingsRow label={t("Language")} hint={t("Of this program: each app has its own.")}>
        <Segmented<Preferences["language"]> ariaLabel={t("Language")} value={prefs.language} onChange={(language) => void save({ language })} options={LANGS} />
      </SettingsRow>
      <SettingsRow label={t("Appearance")} hint={t("The colours of the window.")}>
        <Segmented<Preferences["theme"]>
          ariaLabel={t("Appearance")}
          value={prefs.theme}
          onChange={(theme) => void save({ theme })}
          options={[
            { value: "light", label: t("Light") },
            { value: "dark", label: t("Dark") },
            { value: "system", label: t("Like the system") },
          ]}
        />
      </SettingsRow>
      <SettingsRow label={t("Look for new versions once a week")} hint={t("It only looks: it never downloads or installs anything by itself.")}>
        <Switch checked={prefs.weeklyCheck} onChange={(weeklyCheck) => void save({ weeklyCheck, updateNoticeSeen: true })} label={t("Look for new versions once a week")} />
      </SettingsRow>
      <SettingsRow label={t("Recent files")} hint={t("How many to list on the page.")}>
        <Segmented
          ariaLabel={t("Recent files")}
          value={String(prefs.recentShown)}
          onChange={(n) => void save({ recentShown: Number(n) })}
          options={[
            { value: "6", label: "6" },
            { value: "10", label: "10" },
            { value: "20", label: "20" },
            { value: "50", label: t("All") },
          ]}
        />
      </SettingsRow>
      <SettingsRow label={t("Beta versions")} hint={t("Versions to try before they come out for everybody: something may not work. When they are on, the check once a week becomes a check every time the launcher opens.")}>
        <Switch checked={prefs.betaVersions} onChange={(betaVersions) => void save({ betaVersions })} label={t("Beta versions")} />
      </SettingsRow>
    </Dialog>
  );
}
