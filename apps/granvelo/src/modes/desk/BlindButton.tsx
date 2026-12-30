import { useT } from "@theatre-suite/core";
import { Button, Segmented } from "@theatre-suite/ui";
import type { StageSeen } from "../../side/link";
import { toggleSide, useSide } from "../../side/store";
import { useDesk } from "../../store/desk";
import { useDoc } from "../../store/doc";
import { useSettings } from "../../store/settings";
import { toggleBlind, exitBlindAsk } from "./actions";
import "./desk.css";

/**
 * What the faders change and where the real stage can be seen, side by side because they are two halves of one thing.
 * "Live": the faders move the lights. "Blind": they change a memory that only the preview shows. The window of the live
 * stage always shows the real stage, also during Blind. Same pair in Banco and Show.
 */
export function BlindAndLive({ onBlind, disabled = false }: { onBlind: () => void; disabled?: boolean }) {
  const t = useT();
  const on = useDesk((s) => !!s.blind);
  const empty = useDoc((s) => !s.doc?.memories.length);
  const open = useSide((s) => s.open.stage > 0);
  return (
    <span className="gv-blindlive" onMouseDown={(e) => e.preventDefault()}>
      <span className="gv-blindlive__seg" data-blind={on ? "" : undefined}>
        <Segmented<"live" | "blind">
          small
          ariaLabel={t("What the faders change")}
          value={on ? "blind" : "live"}
          onChange={(v) => (v === "blind") !== on && onBlind()}
          options={[
            { value: "live", label: t("Live"), disabled, title: t("The faders move the lights on stage.") },
            {
              value: "blind",
              label: t("Blind"),
              icon: "eyeOff",
              disabled: disabled || (empty && !on),
              title: empty && !on ? t("Blind needs a memory to change") : `${t("Blind: change a memory without touching the stage")} · Ctrl B`,
            },
          ]}
        />
      </span>
      <Button
        variant="sm"
        icon="monitor"
        on={open}
        aria-pressed={open}
        aria-label={t("Live stage window")}
        title={open ? t("Close the live stage window") : t("A window of its own, also for a second screen: always what is really on stage, even while you work in Blind")}
        onClick={() => toggleSide(t, "stage")}
      >
        <span className="gv-bl">{t("Live stage window")}</span>
      </Button>
    </span>
  );
}

/** Banco, above the preview: how it is seen, groups and Main shown or not, Blind and the window of the live stage. */
export function DeskStrip() {
  const t = useT();
  const seen = useSettings((s) => s.settings.deskSeen);
  return (
    <div className="gv-deskstrip">
      <Segmented<StageSeen>
        small
        ariaLabel={t("Seen from")}
        value={seen}
        onChange={(deskSeen) => useSettings.getState().update({ deskSeen })}
        options={[
          { value: "front", label: t("Audience"), title: t("From the audience") },
          { value: "plan", label: t("Above"), title: t("From above") },
          { value: "both", label: t("Both") },
          { value: "free", label: "3D" },
        ]}
      />
      <MastersToggles small />
      <span className="ts-spacer" />
      <BlindAndLive onBlind={() => void toggleBlind(t)} />
    </div>
  );
}

/** The band shown while Blind is on. */
export function BlindBand() {
  const t = useT();
  const doc = useDoc((s) => s.doc)!;
  const blind = useDesk((s) => s.blind);
  const liveId = useDesk((s) => s.liveMemoryId);
  if (!blind) return null;
  const mem = doc.memories.find((m) => m.id === blind.memoryId);
  const live = doc.memories.find((m) => m.id === liveId);
  return (
    <div className="gv-blindband" role="status">
      <strong>BLIND</strong>
      <span className="gv-blindband__text ts-ellipsis">
        {live
          ? t("You are changing memory {n} and only this preview shows it. On stage, and in the live stage window, memory {m} stays.", { n: mem?.number ?? "", m: live.number })
          : t("You are changing memory {n} and only this preview shows it. The stage and the live stage window stay as they are.", { n: mem?.number ?? "" })}
      </span>
      <span className="ts-spacer" />
      <Button variant="sm" icon="x" onClick={() => void exitBlindAsk(t)}>
        {t("Leave Blind")} · Esc
      </Button>
    </div>
  );
}

/** Two switches: the group faders and the Grand Master ("Main"), each shown or hidden on its own (Banco and Show). */
export function MastersToggles({ small = false }: { small?: boolean }) {
  const t = useT();
  const groups = useSettings((s) => s.settings.deskGroups);
  const main = useSettings((s) => s.settings.deskMain);
  return (
    <>
      <Button
        variant={small ? "sm" : "ghost"}
        icon="sliders"
        on={groups}
        aria-pressed={groups}
        title={groups ? t("Hide the group faders") : t("Show the group faders")}
        onClick={() => useSettings.getState().update({ deskGroups: !groups })}
      >
        <span className="gv-bl">{t("Groups")}</span>
      </Button>
      <Button
        variant={small ? "sm" : "ghost"}
        icon="sun"
        on={main}
        aria-pressed={main}
        title={main ? t("Hide the Grand Master") : t("Show the Grand Master")}
        onClick={() => useSettings.getState().update({ deskMain: !main })}
      >
        <span className="gv-bl">{t("Main")}</span>
      </Button>
    </>
  );
}
