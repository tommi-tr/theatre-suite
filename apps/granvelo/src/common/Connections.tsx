import { useEffect, useState, type ReactNode } from "react";
import { isMac, usePadState, useT } from "@theatre-suite/core";
import { AlertBand, Icon } from "@theatre-suite/ui";
import { isTauri } from "../lib/api";
import type { DmxErrorCode, DmxStatus, LinkState } from "../lib/dmx";
import { useOutput } from "../store/output";
import { useSettings } from "../store/settings";
import { useUi, type ConnectionTab } from "../store/ui";
import { openConnections } from "../modes/show/actions";
import "./output.css";

type T = ReturnType<typeof useT>;

/** "DMX USB Pro · connesso", "Uscita simulata", "Cavo scollegato · riprovo…" */
export function linkLabel(t: T, link: LinkState): string {
  switch (link.state) {
    case "idle":
      return t("Not connected");
    case "connecting":
      return t("Connecting…");
    case "connected":
      return link.kind === "pro" ? t("DMX USB Pro · connected") : t("Open DMX · connected");
    case "simulated":
      return t("Simulated output");
    case "lost":
      return t("Cable unplugged · retrying…");
    case "error":
      return t("Not connected");
  }
}

export const kindLabel = (t: T, kind: "pro" | "open") => (kind === "pro" ? t("Pro (with its own processor)") : t("Open DMX (simple FTDI cable)"));

export function seconds(t: T, ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? t("{n} s", { n: s }) : t("{n} min", { n: Math.floor(s / 60) });
}

/** Re-renders every second while `on` (for "da 12 s"). */
export function useTicking(on: boolean) {
  const [, setN] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setN((n) => n + 1), 1000);
    return () => window.clearInterval(id);
  }, [on]);
}

/** What went wrong with "Connetti", in plain words. */
export function problemText(t: T, code: DmxErrorCode): { title: string; text: string } {
  switch (code) {
    case "noCable":
      return {
        title: t("No USB-DMX cable found"),
        text: isMac ? t("Plug the cable into a USB port of the computer and press Connect again. macOS already has the driver of the usual cables (FTDI).") : t("Plug the cable into a USB port of the computer and press Connect again. The first time, Windows downloads the driver by itself from Windows Update: it can take a minute."),
      };
    case "notFound":
      return { title: t("The chosen cable is not there"), text: t("Check that the cable is plugged in, or choose “Automatic choice” in Connections → DMX cable.") };
    case "busy":
      return { title: t("The cable is used by another program"), text: t("Close the other lighting programs (or anything else that uses the cable) and try again.") };
    case "openFailed":
      return { title: t("The cable does not answer"), text: t("Unplug the cable, plug it back in and try again. If it keeps happening, look at the list in Connections → DMX cable.") };
    case "chooseCable":
      return {
        title: t("Which one is the DMX cable?"),
        text: t("There are several USB adapters that could be the cable and none answered by itself. Choose it in Connections → DMX cable, then press Connect."),
      };
    case "engineStopped":
      return {
        title: t("The DMX output stopped after an internal error"),
        text: t("The lights keep their last state. Granvelo restarted the output without sending anything: press Connect to go on."),
      };
  }
}

/** What is known of the cable in use. */
export function Facts({ status }: { status: DmxStatus }) {
  const t = useT();
  const live = useOutput((s) => s.live);
  const link = status.link;
  const d = status.device;
  const rows: [string, ReactNode][] = [];
  if (d) rows.push([t("Device"), `${d.name}${d.manufacturer && !d.name.includes(d.manufacturer) ? ` · ${d.manufacturer}` : ""} · ${d.port}`]);
  if (link.state === "connected" || link.state === "lost") rows.push([t("Type"), kindLabel(t, link.kind)]);
  if (status.detail) rows.push([t("Details"), status.detail]);
  if (link.state === "connected" || link.state === "simulated") rows.push([t("Updates"), t("{n} per second", { n: Math.round(live.fps) })]);
  if (!rows.length) return null;
  return (
    <dl className="gv-out-facts">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

type Tone = "ok" | "stop" | "idle";

/** Each thing that can be connected, as it is now: in a word, and with a colour. */
export function useConnections(): Record<ConnectionTab, { tone: Tone; text: string }> {
  const t = useT();
  const link = useOutput((s) => s.status.link);
  const phoneOn = useSettings((s) => s.settings.phoneEnabled) && isTauri;
  const padOn = useSettings((s) => s.settings.gamepad);
  const microphone = useSettings((s) => s.settings.sound.microphone);
  const { pad } = usePadState();
  return {
    dmx: { tone: link.state === "connected" ? "ok" : link.state === "lost" || link.state === "error" ? "stop" : "idle", text: linkLabel(t, link) },
    phone: { tone: phoneOn ? "ok" : "idle", text: phoneOn ? t("On") : t("Off") },
    controller: { tone: pad && padOn ? "ok" : "idle", text: !pad ? t("Not connected") : padOn ? t("Connected") : t("Connected, but switched off") },
    sound: { tone: "idle", text: microphone ? t("From a microphone") : t("From this computer") },
  };
}

/**
 * Top bar, left: the page of the connections, with a symbol for each thing (DMX cable, phone, controller) that is green when it is
 * connected. A second click goes back to the page of before.
 */
export function ConnectionsButton() {
  const t = useT();
  const here = useUi((s) => s.mode === "connections");
  const link = useOutput((s) => s.status.link);
  const now = useConnections();
  useEffect(() => {
    void useOutput.getState().init();
  }, []);
  const say = [`${t("DMX cable")}: ${now.dmx.text}`, `${t("Phone")}: ${now.phone.text}`, `${t("Controller")}: ${now.controller.text}`].join("\n");
  return (
    <button
      type="button"
      className={`ts-outpill gv-conn${link.state === "lost" ? " ts-outpill--stop" : ""}`}
      aria-pressed={here}
      aria-label={`${t("Connections")}. ${say}`}
      title={say}
      onClick={() => (here ? useUi.getState().leaveConnections() : openConnections(t))}
    >
      <span className="gv-bl">{t("Connections")}</span>
      <span className="gv-conn__one" data-tone={now.dmx.tone} data-busy={link.state === "connecting" ? "" : undefined}>
        <Icon name="plug" size={14} />
      </span>
      <span className="gv-conn__one" data-tone={now.phone.tone}>
        <Icon name="phone" size={14} />
      </span>
      <span className="gv-conn__one" data-tone={now.controller.tone}>
        <Icon name="gamepad" size={15} />
      </span>
    </button>
  );
}

/** Red band under the top bar while the cable is lost, or when it could not be connected. */
export function OutputBanner() {
  const t = useT();
  const link = useOutput((s) => s.status.link);
  const problemOpen = useOutput((s) => s.problemOpen);
  const here = useUi((s) => s.mode === "connections");
  // The page says it better.
  if (here) return null;
  const action = { label: t("Connections"), icon: "plug" as const, onClick: () => openConnections(t, "dmx") };
  if (link.state === "error" && problemOpen)
    return (
      <AlertBand tone="stop" title={`${problemText(t, link.code).title}.`} action={action} dismiss={{ label: t("Close"), onClick: () => useOutput.getState().setProblemOpen(false) }}>
        {t("The lights receive nothing.")}
      </AlertBand>
    );
  if (link.state !== "lost") return null;
  return (
    <AlertBand tone="stop" title={t("USB-DMX cable unplugged.")} action={action}>
      {t("Granvelo keeps trying to reconnect it; as soon as it is back, the lights get the current state at once.")}
    </AlertBand>
  );
}
