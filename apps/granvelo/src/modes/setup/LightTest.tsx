import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { restorePoint } from "../../model/check";
import { trialUniverse } from "../../model/desk";
import { CHANNEL_INFO, channelColor, channelLabel } from "../../model/fixtureTypes";
import type { Fixture } from "../../model/types";
import { useDesk } from "../../store/desk";
import { isSending, useOutput } from "../../store/output";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { Fader } from "../desk/Fader";
import "../desk/desk.css";

const say = (e: unknown) => useUi.getState().showToast(String(e), "error");

/**
 * Indirizzi, "Try this light": its channels as faders, straight to the light, to see at once whether red is on the first
 * channel. It starts with the first fader touched; the other lights do not change; leaving the light or the page puts back
 * what was there. No memory is touched.
 */
export function LightTest({ f }: { f: Fixture }) {
  const t = useT();
  const units = useSettings((s) => s.settings.units);
  const sending = useOutput((s) => isSending(s.status));
  const under = useOutput((s) => s.under);
  // null = not trying yet: the faders show what the light receives now.
  const [row, setRow] = useState<number[] | null>(null);
  const before = useRef<{ values: Uint8Array; testChannels: number | null } | null>(null);

  const giveBack = useCallback(() => {
    const b = before.current;
    before.current = null;
    if (!b) return;
    const out = useOutput.getState();
    // Once the desk has the output it knows better than the picture taken before (an address may have changed since).
    if (useDesk.getState().active && !b.testChannels) return useDesk.getState().resend();
    void out
      .setUniverse(b.values)
      .then(() => (b.testChannels ? out.startTest(b.testChannels) : undefined))
      .catch(say);
  }, []);
  useEffect(() => giveBack, [giveBack]);

  // The output follows the faders, and the light when its address or its channels change meanwhile.
  const patch = JSON.stringify([f.address, f.channels.length]);
  useEffect(() => {
    if (row && before.current) void useOutput.getState().setUniverse(trialUniverse(before.current.values, f, row)).catch(say);
  }, [row, patch]); // eslint-disable-line react-hooks/exhaustive-deps

  if (f.address === null || f.unused || !sending)
    return (
      <section className="gv-sec">
        <h4 className="gv-sec__title">{t("Try this light")}</h4>
        <p className="gv-su-hint">{f.unused ? t("This light is not used in this production: it receives nothing.") : f.address === null ? t("Give it an address first.") : t("Connect the DMX cable to try the light from here.")}</p>
        {f.address !== null && !f.unused ? (
          <Button variant="sm" icon="plug" onClick={() => void useOutput.getState().connect().catch(say)}>
            {t("Connect")}
          </Button>
        ) : null}
      </section>
    );

  const now = f.channels.map((_, i) => row?.[i] ?? under[f.address! + i - 1] ?? 0);
  const send = (next: number[]) => {
    if (!before.current) {
      const out = useOutput.getState();
      before.current = { values: restorePoint(out.under), testChannels: out.live.test ? out.live.test.of : null };
      if (out.live.test) void out.stopTest().catch(say);
    }
    setRow(next);
  };
  return (
    <section className="gv-sec" data-trying={row ? "" : undefined}>
      <h4 className="gv-sec__title">{t("Try this light")}</h4>
      <p className="gv-su-hint">{t("Move a fader: only this light answers. If the wrong colour comes on, change the order of the channels below.")}</p>
      <div className="gv-lighttest" role="group" aria-label={t("Try this light")}>
        {f.channels.map((ch, i) => {
          const lab = channelLabel(ch);
          const text = lab.custom ? lab.text : t(lab.text);
          return (
            <Fader
              key={i}
              value={now[i]}
              onChange={(v) => send(now.map((x, k) => (k === i ? v : x)))}
              label={text}
              color={channelColor(ch.function, f.typeId)}
              swatch={CHANNEL_INFO[ch.function].kind === "color" || ch.function === "dimmer"}
              sub={String(f.address! + i)}
              units={units}
              narrow
            />
          );
        })}
      </div>
      <div className="gv-lighttest__row">
        <Button variant="sm" icon="sun" onClick={() => send(now.map(() => 255))}>
          {t("All at full")}
        </Button>
        <Button variant="sm" icon="blackout" onClick={() => send(now.map(() => 0))}>
          {t("Off")}
        </Button>
        {row ? (
          <Button
            variant="sm"
            icon="check"
            onClick={() => {
              setRow(null);
              giveBack();
            }}
          >
            {t("End the test")}
          </Button>
        ) : null}
      </div>
      {row ? (
        <p className="gv-su-hint">
          <Icon name="info" size={12} /> {t("It is only a test: no memory changes. When you choose another light or leave this page, the stage goes back as it was.")}
        </p>
      ) : null}
    </section>
  );
}
