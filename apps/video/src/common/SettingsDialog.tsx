import { LANGS, useT, type Lang, type ThemePref } from "@theatre-suite/core";
import {
  AppLogo,
  Button,
  Dialog,
  Kbd,
  Segmented,
  SettingsFooter,
  SettingsLayout,
  SettingsRow as Row,
  Switch,
  type SettingsCategory,
} from "@theatre-suite/ui";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { isTauri } from "../lib/api";
import { licenses } from "../lib/licenses";
import { APP_NAME, APP_VERSION, LOGO } from "../lib/version";
import { useSettings } from "../store/settings";
import { useUi, type SettingsTab } from "../store/ui";
import { SHOW_KEYS } from "../show/keys";

/** Stable reference: Dialog refocuses its first button whenever `onClose` changes. */
const close = () => useUi.getState().closeDialog();

const PROJECT_PAGE = "https://github.com/tommi-tr/theatre-suite";

const TABS: (SettingsCategory<SettingsTab> & { label: string })[] = [
  { id: "general", label: "General", icon: "settings" },
  { id: "projection", label: "Projection", icon: "monitor" },
  { id: "keys", label: "Keys", icon: "keyboard" },
  { id: "about", label: "About", icon: "info" },
];

/** Settings, with the categories on the left. Every change applies at once and is kept. */
export function SettingsDialog() {
  const t = useT();
  const tab = useUi((x) => x.settingsTab);
  return (
    <Dialog
      title={t("Settings")}
      icon="settings"
      onClose={close}
      closeLabel={t("Close")}
      width={820}
      footer={<SettingsFooter text={`Video ${APP_VERSION} · Theatre Suite`} doneLabel={t("Done")} onDone={close} licenses={licenses} />}
    >
      <SettingsLayout
        categories={TABS.map((x) => ({ ...x, label: t(x.label) }))}
        active={tab}
        onSelect={(id) => useUi.getState().setSettingsTab(id)}
        label={t("Settings")}
        height={480}
      >
        {tab === "general" ? (
          <GeneralPane />
        ) : tab === "projection" ? (
          <ProjectionPane />
        ) : tab === "keys" ? (
          <KeysPane />
        ) : (
          <AboutPane />
        )}
      </SettingsLayout>
    </Dialog>
  );
}

function GeneralPane() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  return (
    <>
      <Row label={t("Appearance")} hint={t("Dark is better backstage and does not light up the booth; light is easier to read in daylight.")}>
        <Segmented<ThemePref>
          small
          ariaLabel={t("Appearance")}
          value={s.theme}
          onChange={(theme) => update({ theme })}
          options={[
            { value: "light", label: t("Light"), icon: "sun" },
            { value: "dark", label: t("Dark"), icon: "moon" },
            { value: "system", label: t("Like the system"), icon: "monitor" },
          ]}
        />
      </Row>
      <Row label={t("Language")}>
        <Segmented<Lang> small ariaLabel={t("Language")} value={s.language} onChange={(language) => update({ language })} options={LANGS} />
      </Row>
    </>
  );
}

/** Settings → Projection. */
function ProjectionPane() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  return (
    <>
      <Row label={t("Open the screens when entering Show")} hint={t("The projector shows black until the first GO.")}>
        <Switch checked={s.openOnShow} onChange={(openOnShow) => update({ openOnShow })} label={t("Open the screens when entering Show")} />
      </Row>
      <Row label={t("Largest size of the images")} hint={t("Bigger photographs are made smaller when they are added: the show opens faster and weighs less.")}>
        <Segmented<"1920" | "3840">
          small
          ariaLabel={t("Largest size of the images")}
          value={String(s.maxImage) as "1920" | "3840"}
          onChange={(v) => update({ maxImage: v === "1920" ? 1920 : 3840 })}
          options={[
            { value: "1920", label: "Full HD" },
            { value: "3840", label: "4K" },
          ]}
        />
      </Row>
    </>
  );
}

/** Settings → Keys: the keys of Show, the ones of the remote controls for presentations included. */
function KeysPane() {
  const t = useT();
  return (
    <>
      {SHOW_KEYS.map((k) => (
        <Row key={k.id} label={t(k.label)} hint={k.hint ? t(k.hint) : undefined}>
          <span className="vd-keys">
            {k.keys.map((x) => (
              <Kbd key={x}>{x === "Space" ? t("Space") : x}</Kbd>
            ))}
          </span>
        </Row>
      ))}
    </>
  );
}

function AboutPane() {
  const t = useT();
  const copy = async () => {
    try {
      if (isTauri) await writeText(PROJECT_PAGE);
      else await navigator.clipboard.writeText(PROJECT_PAGE);
      useUi.getState().showToast(t("Address copied."));
    } catch (e) {
      useUi.getState().showToast(String(e), "error");
    }
  };
  return (
    <div className="vd-set-about">
      <AppLogo accentPath={LOGO.accent} inkPath={LOGO.ink} label="Video" size={44} strokeWidth={LOGO.stroke(44)} />
      <div>
        <div className="ts-set-row__label">
          {APP_NAME}
        </div>
        <div className="ts-field__hint">
          {t(
            "Prepares and projects everything seen on the screens of a show. Cue can run it all during the evening. Part of the Theatre Suite.",
          )}
        </div>
        <div className="ts-field__hint">{t("Everything stays on this computer: Video does not use the internet and sends nothing.")}</div>
        <div className="ts-field__hint">{t("While the screens are open the computer does not go to sleep.")}</div>
        <div className="vd-set-link">
          <span className="ts-muted">{t("Code and versions")}</span>
          <span className="vd-set-link__url">github.com/tommi-tr/theatre-suite</span>
          <Button variant="sm" icon="copy" onClick={() => void copy()}>
            {t("Copy the address")}
          </Button>
        </div>
      </div>
    </div>
  );
}
