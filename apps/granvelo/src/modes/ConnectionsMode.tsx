import { useT } from "@theatre-suite/core";
import { Button, Icon, type IconName } from "@theatre-suite/ui";
import { ControllerPane } from "../common/ControllerPane";
import { useConnections } from "../common/Connections";
import { DmxPane } from "../common/DmxPane";
import { PhonePane } from "../common/PhonePane";
import { SoundPane } from "../common/SoundPane";
import { useUi, type ConnectionTab } from "../store/ui";

const CONNECTION_TABS: { id: ConnectionTab; label: string; icon: IconName }[] = [
  { id: "dmx", label: "DMX cable", icon: "plug" },
  { id: "phone", label: "Phone", icon: "phone" },
  { id: "controller", label: "Controller", icon: "gamepad" },
  { id: "sound", label: "Music", icon: "music" },
];

/**
 * The page of everything that can be connected to Granvelo, opened with the button at the top left. On the left each thing with how it
 * is now, on the right all the room for the one chosen. It works with no show open too.
 */
export function ConnectionsMode() {
  const t = useT();
  const tab = useUi((s) => s.connectionTab);
  const now = useConnections();
  return (
    <div className="gv-connp">
      <nav className="gv-connp__nav" aria-label={t("Connections")}>
        {CONNECTION_TABS.map((x) => (
          <button key={x.id} type="button" className="gv-connp__item" aria-current={x.id === tab ? "page" : undefined} data-tone={now[x.id].tone} onClick={() => useUi.getState().setConnectionTab(x.id)}>
            <span className="gv-connp__icon">
              <Icon name={x.icon} size={19} />
            </span>
            <span className="gv-connp__text">
              <strong>{t(x.label)}</strong>
              <span>{now[x.id].text}</span>
            </span>
          </button>
        ))}
        <span className="ts-spacer" />
        <Button variant="ghost" icon="arrowLeft" onClick={() => useUi.getState().leaveConnections()}>
          {t("Back to the work")}
        </Button>
      </nav>
      <main className="gv-connp__main" key={tab}>
        {tab === "dmx" ? <DmxPane /> : <div className="gv-connp__one">{tab === "phone" ? <PhonePane /> : tab === "sound" ? <SoundPane /> : <ControllerPane />}</div>}
      </main>
    </div>
  );
}
