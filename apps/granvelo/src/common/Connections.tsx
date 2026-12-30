import { useEffect, useRef, useState, type ReactNode } from "react";
import { isMac, usePadState, useT } from "@theatre-suite/core";
import { AlertBand, Button, Icon, type IconName } from "@theatre-suite/ui";
import { isTauri } from "../lib/api";
import type { DmxErrorCode, DmxStatus, LinkState } from "../lib/dmx";
import { useOutput } from "../store/output";
import { useSettings } from "../store/settings";
import { useShow } from "../store/show";
import { useUi, type ConnectionTab } from "../store/ui";
import { lockedSays } from "../modes/show/actions";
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

function seconds(t: T, ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? t("{n} s", { n: s }) : t("{n} min", { n: Math.floor(s / 60) });
}

/** Re-renders every second while `on` (for "da 12 s"). */
function useTicking(on: boolean) {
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

function Popover({ onClose, label, children }: { onClose: () => void; label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const anchor = ref.current?.parentElement;
      if (anchor && !anchor.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);
  return (
    <div ref={ref} className="gv-out-pop" role="dialog" aria-label={label}>
      {children}
    </div>
  );
}

function Facts({ status }: { status: DmxStatus }) {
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

/** One thing that can be connected: what it is, how it is now, what to do. */
function Card({ icon, title, state, tone, children }: { icon: IconName; title: string; state: string; tone: "ok" | "stop" | "idle"; children?: ReactNode }) {
  return (
    <section className="gv-conncard" data-tone={tone}>
      <span className="gv-conncard__icon">
        <Icon name={icon} size={17} />
      </span>
      <div className="gv-conncard__body">
        <div className="gv-conncard__head">
          <strong>{title}</strong>
          <span className="gv-conncard__state">
            <span className={`ts-dot ${tone === "ok" ? "ts-dot--go" : tone === "stop" ? "ts-dot--stop" : ""}`} />
            {state}
          </span>
        </div>
        {children}
      </div>
    </section>
  );
}

/**
 * Top bar, left: everything that is connected (DMX cable, phone, controller), always in sight, and a panel with what to do
 * for each one. The details are in the Connections window.
 */
export function ConnectionsButton() {
  const t = useT();
  const status = useOutput((s) => s.status);
  const problemOpen = useOutput((s) => s.problemOpen);
  const locked = useShow((s) => s.locked);
  const phoneOn = useSettings((s) => s.settings.phoneEnabled) && isTauri;
  const padOn = useSettings((s) => s.settings.gamepad);
  const { pad } = usePadState();
  const [asked, setOpen] = useState(false);
  useEffect(() => {
    void useOutput.getState().init();
  }, []);
  const link = status.link;
  const out = useOutput.getState();
  const problem = link.state === "error" ? problemText(t, link.code) : null;
  // A failed "Connect" opens the panel by itself, with what went wrong.
  const open = asked || (!!problem && problemOpen);
  useTicking(open && link.state === "lost");
  const close = () => {
    setOpen(false);
    out.setProblemOpen(false);
  };
  const details = (tab: ConnectionTab) => () => {
    if (lockedSays(t)) return;
    close();
    useUi.getState().openConnections(tab);
  };
  const run = (fn: () => Promise<void>) => () => void fn().catch((e) => useUi.getState().showToast(String(e), "error"));

  const none = link.state === "idle" || link.state === "error";
  const dmxTone = link.state === "connected" ? "ok" : link.state === "lost" || problem ? "stop" : "idle";
  const padTone = pad && padOn ? "ok" : "idle";
  const padText = !pad ? t("Not connected") : padOn ? t("Connected") : t("Connected, but switched off");
  const phoneText = phoneOn ? t("On") : t("Off");
  const dmxText = link.state === "simulated" ? t("Not connected") : linkLabel(t, link);
  const say = [`${t("DMX cable")}: ${linkLabel(t, link)}`, `${t("Phone")}: ${phoneText}`, `${t("Controller")}: ${padText}`].join(" · ");
  return (
    <div className="gv-out">
      <button
        type="button"
        className={`ts-outpill gv-conn${link.state === "lost" ? " ts-outpill--stop" : ""}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t("Connections")}. ${say}`}
        title={say}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <span className="gv-bl">{t("Connections")}</span>
        <span className="gv-conn__one" data-tone={dmxTone} data-busy={link.state === "connecting" ? "" : undefined}>
          <span className={`ts-dot ${dmxTone === "ok" ? "ts-dot--go" : dmxTone === "stop" ? "ts-dot--stop" : ""}`} />
          {link.state === "simulated" ? t("Simulated") : "DMX"}
        </span>
        <span className="gv-conn__one" data-tone={phoneOn ? "ok" : "idle"}>
          <Icon name="phone" size={14} />
        </span>
        <span className="gv-conn__one" data-tone={padTone}>
          <Icon name="gamepad" size={15} />
        </span>
        <Icon name="chevDown" size={12} />
      </button>
      {open ? (
        <Popover onClose={close} label={t("Connections")}>
          <Card icon="plug" title={t("DMX cable")} state={dmxText} tone={dmxTone}>
            {problem ? (
              <>
                <p className="gv-out-pop__text">
                  <strong>{problem.title}.</strong> {problem.text}
                </p>
                {link.state === "error" && link.code !== "noCable" ? <p className="gv-out-pop__detail">{link.message}</p> : null}
              </>
            ) : link.state === "lost" ? (
              <p className="gv-out-pop__text">
                {t("The cable was unplugged {time} ago. Granvelo tries to reconnect it every second (attempts: {n}). Plug it back into the same or another USB port.", {
                  time: seconds(t, Date.now() - link.sinceMs),
                  n: link.attempts,
                })}
              </p>
            ) : link.state === "connecting" ? (
              <p className="gv-out-pop__text">{t("Granvelo is looking for the cable and asking it what type it is.")}</p>
            ) : link.state === "connected" ? (
              <Facts status={status} />
            ) : (
              <p className="gv-out-pop__text">{t("It goes from the computer to the lights. Until you connect it, nothing is sent.")}</p>
            )}
            <div className="gv-out-pop__actions">
              {none || link.state === "simulated" ? (
                <Button variant="primary" icon="plug" onClick={run(() => out.connect())}>
                  {problem ? t("Try again") : t("Connect")}
                </Button>
              ) : (
                <Button icon="x" disabled={locked} title={locked ? t("Lock is on: hold the Lock button or press Ctrl L to unlock.") : undefined} onClick={run(() => out.disconnect())}>
                  {t("Disconnect")}
                </Button>
              )}
              <Button variant="ghost" disabled={locked} onClick={details("dmx")}>
                {t("Choose the cable, test…")}
              </Button>
            </div>
          </Card>
          <Card icon="phone" title={t("Phone")} state={isTauri ? phoneText : t("Available in the installed app.")} tone={phoneOn ? "ok" : "idle"}>
            <p className="gv-out-pop__text">{t("Move the lights and give GO from the stage, on the same Wi-Fi.")}</p>
            <div className="gv-out-pop__actions">
              <Button disabled={locked} onClick={details("phone")}>
                {phoneOn ? t("Show the QR code") : t("Connect a phone")}
              </Button>
            </div>
          </Card>
          <Card icon="gamepad" title={t("Controller")} state={padText} tone={padTone}>
            <p className="gv-out-pop__text">{pad ? t("Moves the lights and gives GO in Desk and Show.") : t("Connect it by USB or Bluetooth and press any button on it.")}</p>
            <div className="gv-out-pop__actions">
              {pad && !padOn ? (
                <Button variant="primary" disabled={locked} onClick={() => useSettings.getState().update({ gamepad: true })}>
                  {t("Use it")}
                </Button>
              ) : null}
              <Button disabled={locked} onClick={details("controller")}>
                {t("Buttons and instructions")}
              </Button>
            </div>
          </Card>
          <Card icon="monitor" title={t("Without a DMX cable")} state={link.state === "simulated" ? t("In use") : t("Off")} tone={link.state === "simulated" ? "ok" : "idle"}>
            <p className="gv-out-pop__text">{t("Simulated output: everything works, nothing goes to the lights. For preparing the show at home.")}</p>
            <div className="gv-out-pop__actions">
              {link.state === "simulated" ? (
                <Button disabled={locked} onClick={run(() => out.disconnect())}>
                  {t("Stop using it")}
                </Button>
              ) : none ? (
                <Button onClick={run(() => out.useSimulated())}>{t("Use it")}</Button>
              ) : null}
            </div>
          </Card>
        </Popover>
      ) : null}
    </div>
  );
}

/** Red band under the top bar while the cable is lost. */
export function OutputBanner() {
  const t = useT();
  const link = useOutput((s) => s.status.link);
  if (link.state !== "lost") return null;
  return (
    <AlertBand
      tone="stop"
      title={t("USB-DMX cable unplugged.")}
      action={{ label: t("Choose the cable, test…"), icon: "plug", onClick: () => !lockedSays(t) && useUi.getState().openConnections("dmx") }}
    >
      {t("Granvelo keeps trying to reconnect it; as soon as it is back, the lights get the current state at once.")}
    </AlertBand>
  );
}
