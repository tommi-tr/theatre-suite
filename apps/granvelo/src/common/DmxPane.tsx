import { useEffect, useMemo } from "react";
import { isMac, useT } from "@theatre-suite/core";
import { Button, Segmented, SettingsRow as Row } from "@theatre-suite/ui";
import { copyText, devicesReport, type DmxDevice } from "../lib/dmx";
import { APP_NAME } from "../lib/version";
import { occupiedChannels } from "../model/addresses";
import { useDoc } from "../store/doc";
import { isSending, useOutput } from "../store/output";
import { useSettings, type DmxType } from "../store/settings";
import { useUi } from "../store/ui";
import { Facts, linkLabel, problemText, seconds, useTicking } from "./Connections";
import "./output.css";

/** Connections → DMX cable: the cable, its type, the devices found, the test pattern. */
export function DmxPane() {
  const t = useT();
  const s = useSettings((x) => x.settings);
  const update = useSettings((x) => x.update);
  const status = useOutput((x) => x.status);
  const live = useOutput((x) => x.live);
  const devices = useOutput((x) => x.devices);
  const loading = useOutput((x) => x.devicesLoading);
  const browser = useOutput((x) => x.browser);
  const doc = useDoc((x) => x.doc);
  const link = status.link;
  const sending = isSending(status);
  const testing = live.test !== null;
  // The test runs over the channels the show uses (1 … the highest one), or the first 24 without a show.
  const testChannels = useMemo(() => {
    let max = 0;
    for (const f of doc?.fixtures ?? []) if (!f.unused) for (const ch of occupiedChannels(f)) max = Math.max(max, ch);
    return max || 24;
  }, [doc]);
  useEffect(() => {
    void useOutput
      .getState()
      .init()
      .then(() => useOutput.getState().refreshDevices());
  }, []);
  // Leaving the page stops the test: it never keeps running unseen.
  useEffect(
    () => () =>
      void useOutput
        .getState()
        .stopTest()
        .catch(() => {}),
    [],
  );
  useTicking(link.state === "lost");
  // Seen here: the band above the other pages is not needed any more.
  useEffect(() => useOutput.getState().setProblemOpen(false), [link.state]);
  const out = useOutput.getState();
  const fail = (e: unknown) => useUi.getState().showToast(String(e), "error");
  const guessText = (d: DmxDevice) =>
    d.guess === "pro"
      ? t("Looks like a Pro cable")
      : d.guess === "ftdi"
        ? t("FTDI chip: Open DMX, or a Pro that Granvelo recognises when connecting")
        : d.guess === "otherUsb"
          ? t("Generic USB adapter: not a known DMX cable")
          : t("Port of the computer: not a DMX cable");
  const hex = (n: number | null) => (n === null ? "" : n.toString(16).toUpperCase().padStart(4, "0"));
  const meta = (d: DmxDevice) =>
    [d.port, d.manufacturer, d.usb ? `USB ${hex(d.vid)}:${hex(d.pid)}` : null, d.serial ? t("serial {s}", { s: d.serial }) : null].filter(Boolean).join(" · ");
  const copy = async () => {
    try {
      await copyText(devicesReport(devices, status, `${APP_NAME} · ${typeof navigator !== "undefined" ? navigator.platform : ""}`));
      useUi.getState().showToast(t("Details copied: paste them in your message to the developers."));
    } catch (e) {
      fail(e);
    }
  };
  const choice = (port: string | null, name: string, sub: string | null, guess: string | null, key: string) => (
    <button key={key} type="button" role="radio" aria-checked={s.dmxDevice === port} className="gv-dmxset__dev" onClick={() => update({ dmxDevice: port })}>
      <span className="gv-dmxset__radio" />
      <span className="gv-dmxset__name">{name}</span>
      {guess ? <span className="gv-dmxset__guess">{guess}</span> : null}
      {sub ? <span className="gv-dmxset__meta">{sub}</span> : null}
    </button>
  );
  const known = s.dmxDevice === null || devices.some((d) => d.port === s.dmxDevice);
  const simulated = link.state === "simulated";
  const none = link.state === "idle" || link.state === "error";
  const problem = link.state === "error" ? problemText(t, link.code) : null;
  return (
    <div className="gv-connp__cols">
      <div>
        <section className="gv-dmxnow" data-tone={link.state === "connected" ? "ok" : link.state === "lost" || problem ? "stop" : "idle"}>
          <h3>{problem ? problem.title : link.state === "connected" ? t("The lights are connected") : simulated ? t("No cable: the output is simulated") : linkLabel(t, link)}</h3>
          <p>
            {problem
              ? problem.text
              : link.state === "lost"
                ? t("The cable was unplugged {time} ago. Granvelo tries to reconnect it every second (attempts: {n}). Plug it back into the same or another USB port.", { time: seconds(t, Date.now() - link.sinceMs), n: link.attempts })
                : link.state === "connecting"
                  ? t("Granvelo is looking for the cable and asking it what type it is.")
                  : link.state === "connected"
                    ? t("What you do on the Desk and in the Show reaches the real lights.")
                    : simulated
                      ? t("Everything works and you see it on the drawn stage, but nothing reaches the real lights. It is for preparing the show at home.")
                      : t("It goes from the computer to the lights. Until you connect it, nothing is sent.")}
          </p>
          {link.state === "error" && link.code !== "noCable" ? <p className="gv-dmxnow__detail">{link.message}</p> : null}
          {link.state === "connected" ? <Facts status={status} /> : null}
          <div className="gv-dmxnow__actions">
            {none || simulated ? (
              <Button variant="primary" icon="plug" onClick={() => out.connect().catch(fail)}>
                {problem ? t("Try again") : t("Connect the cable")}
              </Button>
            ) : (
              <Button icon="x" onClick={() => out.disconnect().catch(fail)}>
                {t("Disconnect")}
              </Button>
            )}
            {none ? (
              <Button icon="monitor" onClick={() => out.useSimulated().catch(fail)}>
                {t("Work without the cable")}
              </Button>
            ) : simulated ? (
              <Button variant="ghost" onClick={() => out.disconnect().catch(fail)}>
                {t("Stop simulating")}
              </Button>
            ) : null}
          </div>
        </section>
        <Row
          label={t("Test the output")}
          hint={
            <>
              {t("Turns on channels 1 to {n} one at a time, at half intensity, to see whether the lights answer.", { n: testChannels })}{" "}
              <span className="gv-dmxset__warn">{t("The connected lights will turn on, even with Blackout or the Grand Master down.")}</span>
            </>
          }
        >
          {testing && live.test ? (
            <span className="gv-dmxset__testing">
              <span className="ts-dot ts-dot--go" />
              {t("Channel {n} of {m}", { n: live.test.channel, m: live.test.of })}
            </span>
          ) : null}
          <Button
            variant={testing ? "danger" : "tool"}
            icon={testing ? "stopF" : "bulb"}
            disabled={!sending && !testing}
            title={sending ? undefined : t("Connect first")}
            onClick={() => (testing ? out.stopTest() : out.startTest(testChannels)).catch(fail)}
          >
            {testing ? t("Stop the test") : t("Start the test")}
          </Button>
        </Row>
        <p className="ts-muted gv-set-foot">
          {isMac ? t("Nothing is installed for this: macOS already has the driver of the usual cables (FTDI).") : t("Nothing is installed on Windows for this: the drivers of the cables come from Windows Update.")}{" "}
          {t("Disconnecting or closing Granvelo leaves the lights as they are: no automatic blackout.")}
        </p>
      </div>
      <div>
        <Row label={t("Type of cable")} hint={t("Auto recognises both families by itself. Choose by hand only if the lights do not answer.")}>
          <Segmented<DmxType>
            small
            ariaLabel={t("Type of cable")}
            value={s.dmxType}
            onChange={(dmxType) => update({ dmxType })}
            options={[
              { value: "auto", label: t("Auto") },
              { value: "pro", label: "Pro" },
              { value: "open", label: "Open DMX" },
            ]}
          />
        </Row>
        <ul className="gv-dmxset__kinds">
          <li>
            <strong>Pro</strong> ·{" "}
            {t("the cable has its own small processor that makes the DMX signal (Enttec DMX USB Pro, DMXking and their copies): the most reliable.")}
          </li>
          <li>
            <strong>Open DMX</strong> ·{" "}
            {t("a simple cable with an FTDI chip: the computer makes the signal itself, so keep it free of heavy work during the show.")}
          </li>
        </ul>
        <div className="gv-dmxset__head">
          <span className="ts-set-row__label">{t("Devices found")}</span>
          <span className="ts-spacer" />
          <Button variant="sm" icon="sync" disabled={loading} onClick={() => void out.refreshDevices()}>
            {t("Refresh list")}
          </Button>
          <Button variant="sm" icon="copy" onClick={() => void copy()}>
            {t("Copy the cable details")}
          </Button>
        </div>
        <div className="gv-dmxset__list" role="radiogroup" aria-label={t("Devices found")}>
          {choice(null, t("Automatic choice"), t("The first USB-DMX cable found"), null, "auto")}
          {devices.map((d) => choice(d.port, d.name, meta(d), guessText(d), d.port))}
          {!known && s.dmxDevice ? choice(s.dmxDevice, s.dmxDevice, t("Not connected now"), null, "missing") : null}
          {devices.length === 0 && !loading ? (
            <div className="gv-dmxset__empty">
              {browser
                ? t("In the browser preview there are no cables: use the simulated output.")
                : isMac
                  ? t("No serial port found. Plug in the cable, then press “Refresh list”.")
                  : t("No serial port found. Plug in the cable: its driver comes from Windows Update, then press “Refresh list”.")}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
