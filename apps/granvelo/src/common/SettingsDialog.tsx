import { LANGS, useT, type Lang, type ThemePref } from "@theatre-suite/core";
import {
  AppLogo,
  Button,
  Dialog,
  Icon,
  Segmented,
  SettingsFooter,
  SettingsLayout,
  SettingsRow as Row,
  type SettingsCategory,
} from "@theatre-suite/ui";
import { licenses } from "../lib/licenses";
import { APP_NAME, APP_VERSION, LOGO } from "../lib/version";
import { useDoc } from "../store/doc";
import { useSettings, type PreviewDetail, type Units } from "../store/settings";
import { useUi, type SettingsTab } from "../store/ui";
import { useMeasure } from "../store/previewDetail";
import { picturesPerSecond } from "../stage/detail";
import { DecimalInput } from "./DecimalInput";
import { ReliabilityPane } from "./ReliabilityPane";

const TABS: SettingsCategory<SettingsTab>[] = [
  { id: "general", label: "General", icon: "settings" },
  { id: "preview", label: "Preview", icon: "eye" },
  { id: "memories", label: "Memories", icon: "bench" },
  { id: "test", label: "Test", icon: "check" },
  { id: "about", label: "About", icon: "info" },
];

/** Settings, with the categories of 10_granvelo.md on the left. */
export function SettingsDialog() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  const tab = useUi((x) => x.settingsTab);
  const close = () => useUi.getState().closeDialog();
  return (
    <Dialog
      title={t("Settings")}
      icon="settings"
      onClose={close}
      closeLabel={t("Close")}
      width={820}
      footer={<SettingsFooter text={`Granvelo ${APP_VERSION} · Theatre Suite`} doneLabel={t("Done")} onDone={close} licenses={licenses} />}
    >
      <SettingsLayout
        categories={TABS.map((x) => ({ ...x, label: t(x.label) }))}
        active={tab}
        onSelect={(id) => useUi.getState().setSettingsTab(id)}
        label={t("Settings")}
        minHeight={400}
      >
        {tab === "general" ? (
          <>
            <Row label={t("Language")}>
              <Segmented<Lang> small ariaLabel={t("Language")} value={s.language} onChange={(language) => update({ language })} options={LANGS} />
            </Row>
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
            <Row label={t("Intensity")} hint={t("How the levels of the faders are written: DMX steps from 0 to 255, as on a lighting desk, or in percent.")}>
              <Segmented<Units>
                small
                ariaLabel={t("Intensity")}
                value={s.units}
                onChange={(units) => update({ units })}
                options={[
                  { value: "dmx", label: "0–255" },
                  { value: "percent", label: "%" },
                ]}
              />
            </Row>
          </>
        ) : tab === "preview" ? (
          <PreviewPane value={s.previewDetail} onChange={(previewDetail) => update({ previewDetail })} />
        ) : tab === "memories" ? (
          <MemoriesPane />
        ) : tab === "test" ? (
          <ReliabilityPane />
        ) : (
          <div className="gv-set-about">
            <AppLogo accentPath={LOGO.accent} inkPath={LOGO.ink} label="Granvelo" size={44} strokeWidth={LOGO.stroke(44)} />
            <div>
              <div className="ts-set-row__label">{APP_NAME}</div>
              <div className="ts-field__hint">{t("The lighting desk of a show: stage, lights, desk and memories. Part of the Theatre Suite.")}</div>
              <div className="ts-field__hint">{t("Everything stays on this computer: Granvelo does not use the internet and sends nothing.")}</div>
              <div className="ts-field__hint">{t("Granvelo sends nothing to the lights until you press “Connect”.")}</div>
            </div>
          </div>
        )}
      </SettingsLayout>
    </Dialog>
  );
}

function PreviewPane({ value, onChange }: { value: PreviewDetail; onChange: (v: PreviewDetail) => void }) {
  const t = useT();
  const auto = useSettings((x) => x.settings.autoDetail);
  const measuring = useMeasure((x) => x.measuring);
  const failed = useMeasure((x) => x.failed);
  const levelName = (l: "essential" | "medium" | "high") => (l === "high" ? t("High") : l === "medium" ? t("Medium") : t("Essential"));
  const options: { value: PreviewDetail; label: string; text: string }[] = [
    { value: "essential", label: t("Essential"), text: t("Pools of light as plain ellipses, no beams or shadows: for old or slow computers.") },
    { value: "medium", label: t("Medium"), text: t("Soft pools of light and see-through beams.") },
    { value: "high", label: t("High"), text: t("Shadows of the scenery, beams in the smoke, halogens warmer when dimmed.") },
    { value: "auto", label: t("Automatic"), text: t("Granvelo measures how smooth the preview is on this computer and chooses the level by itself.") },
  ];
  return (
    <>
      <Row label={t("Detail of the preview")} hint={t("How rich the drawing of the stage is. Less detail keeps the computer free for the lights.")}>
        <Segmented<PreviewDetail>
          small
          ariaLabel={t("Detail of the preview")}
          value={value}
          onChange={onChange}
          options={options.map((o) => ({ value: o.value, label: o.label }))}
        />
      </Row>
      <ul className="gv-set-list">
        {options.map((o) => (
          <li key={o.value} aria-current={o.value === value ? "true" : undefined}>
            <strong>{o.label}</strong> · {o.text}
          </li>
        ))}
      </ul>
      {value === "auto" ? (
        <div className="gv-set-note" aria-live="polite">
          <h3>{t("Automatic: what was measured")}</h3>
          {measuring ? (
            <p>{t("Measuring… Granvelo is drawing a test stage for a couple of seconds. The screen may stutter for a moment.")}</p>
          ) : failed ? (
            <p>{t("This computer cannot draw the stage in 3D: the flat views from above and from the front are used, which are light.")}</p>
          ) : auto ? (
            auto.ms > 0 ? (
              <p>
                {t("On this computer the richest preview is drawn at about {n} pictures a second. Level in use: {level}.", {
                  n: picturesPerSecond(auto.ms),
                  level: levelName(auto.level),
                })}
              </p>
            ) : (
              <p>{t("This computer cannot draw the stage in 3D: the flat views from above and from the front are used, which are light.")}</p>
            )
          ) : (
            <p>{t("Not measured yet: the Medium level is used until the first measurement.")}</p>
          )}
          <p className="ts-muted">
            {t(
              "The measurement lasts a few seconds, never repeats by itself and sends nothing anywhere. Measure again if you change the computer or its graphics card.",
            )}
          </p>
          <div>
            <Button variant="sm" icon="reset" disabled={measuring} onClick={() => void useMeasure.getState().measure()}>
              {auto || failed ? t("Measure again") : t("Measure now")}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Fade to black: a setting of this computer (the operator's habit), shown with the memories. */
function FtbRow() {
  const t = useT();
  const ftbSeconds = useSettings((x) => x.settings.ftbSeconds);
  return (
    <Row label={t("Fade to black time")} hint={t("How long “Fade to black” (F in the Show) takes to go dark and to come back. Saved on this computer.")}>
      <DecimalInput
        value={ftbSeconds}
        min={0}
        max={60}
        decimals={1}
        label={t("Fade to black time")}
        unit="s"
        onChange={(ftbSeconds) => useSettings.getState().update({ ftbSeconds })}
      />
    </Row>
  );
}

function MemoriesPane() {
  const t = useT();
  const doc = useDoc((x) => x.doc);
  if (!doc) {
    return (
      <>
        <div className="gv-set-note">
          <h3>{t("Memories")}</h3>
          <p>{t("These settings belong to the show and are saved in its file. Create or open a show to change them.")}</p>
        </div>
        <FtbRow />
      </>
    );
  }
  const st = doc.settings;
  const RED_WHITE = "@redWhite";
  const change = (patch: Partial<typeof st>) => useDoc.getState().change((d) => ({ ...d, settings: { ...d.settings, ...patch } }), "settings");
  return (
    <>
      <p className="ts-muted gv-set-foot gv-set-foot--top">
        <Icon name="info" size={12} /> {t("These settings belong to the show: they are saved in its file.")}
      </p>
      <Row label={t("Default crossfade")} hint={t("Time of the transition of a new memory. Every memory can then have its own times.")}>
        <DecimalInput
          value={st.defaultCrossfade}
          min={0}
          max={600}
          decimals={1}
          label={t("Default crossfade")}
          unit="s"
          onChange={(defaultCrossfade) => change({ defaultCrossfade })}
        />
      </Row>
      <Row
        label={t("Emergency memory")}
        hint={t("What “Emergency” (E E in the Show) brings on stage. All white at full lights the stage for everyone to see.")}
      >
        <select
          className="ts-select gv-select"
          aria-label={t("Emergency memory")}
          value={st.emergencyMemoryId ?? (st.emergencyLights === "redWhite" ? RED_WHITE : "")}
          onChange={(e) => {
            const v = e.currentTarget.value;
            if (v === RED_WHITE) change({ emergencyMemoryId: null, emergencyLights: "redWhite" });
            else if (!v) change({ emergencyMemoryId: null, emergencyLights: "white" });
            else change({ emergencyMemoryId: v });
          }}
        >
          <option value="">{t("All lights white at full")}</option>
          <option value={RED_WHITE}>{t("All lights red or white at full (red where they can)")}</option>
          {[...doc.memories]
            .sort((a, b) => a.number - b.number)
            .map((m) => (
              <option key={m.id} value={m.id}>
                {m.number} · {m.label || t("Memory {n}", { n: m.number })}
              </option>
            ))}
        </select>
      </Row>
      <FtbRow />
    </>
  );
}
