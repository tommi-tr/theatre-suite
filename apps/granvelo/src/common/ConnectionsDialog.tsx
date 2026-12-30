import { useT } from "@theatre-suite/core";
import { Dialog, SettingsFooter, SettingsLayout, type SettingsCategory } from "@theatre-suite/ui";
import { APP_VERSION } from "../lib/version";
import { useUi, type ConnectionTab } from "../store/ui";
import { ControllerPane } from "./ControllerPane";
import { DmxPane } from "./DmxPane";
import { PhonePane } from "./PhonePane";
import { SoundPane } from "./SoundPane";

const CONNECTION_TABS: SettingsCategory<ConnectionTab>[] = [
  { id: "dmx", label: "DMX cable", icon: "plug" },
  { id: "phone", label: "Phone", icon: "phone" },
  { id: "controller", label: "Controller", icon: "gamepad" },
  { id: "sound", label: "Music", icon: "music" },
];

/** Everything that can be connected to Granvelo, in one window (opened from the Connections button, top left). */
export function ConnectionsDialog() {
  const t = useT();
  const tab = useUi((s) => s.connectionTab);
  const close = () => useUi.getState().closeDialog();
  return (
    <Dialog
      title={t("Connections")}
      icon="plug"
      onClose={close}
      closeLabel={t("Close")}
      width={820}
      footer={<SettingsFooter text={`Granvelo ${APP_VERSION} · Theatre Suite`} doneLabel={t("Done")} onDone={close} />}
    >
      <SettingsLayout categories={CONNECTION_TABS.map((x) => ({ ...x, label: t(x.label) }))} active={tab} onSelect={(id) => useUi.getState().openConnections(id)} label={t("Connections")} minHeight={400}>
        {tab === "dmx" ? <DmxPane /> : tab === "phone" ? <PhonePane /> : tab === "sound" ? <SoundPane /> : <ControllerPane />}
      </SettingsLayout>
    </Dialog>
  );
}
