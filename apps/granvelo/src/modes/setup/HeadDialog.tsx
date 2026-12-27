import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { pads, useLang, useT, type TFunc } from "@theatre-suite/core";
import { Button, Dialog, Icon } from "@theatre-suite/ui";
import { fmtNum } from "../../lib/format";
import { FINE, PAD_SPEEDS } from "../../lib/pad";
import { restorePoint } from "../../model/check";
import { MIN_SAMPLES, POOR_ERROR, aimHead, guessHead, headModel, headSetup, solveCalibration, withHeadPosition, type CalibrationResult } from "../../model/heads";
import { whiteRow } from "../../model/looks";
import { setHeadSetup } from "../../model/points";
import { patchValues } from "../../model/universe";
import type { Fixture, GranveloDoc, HeadCalibration, HeadSample, Vec3 } from "../../model/types";
import { StageView2D, lightPosition } from "../../stage";
import { useDoc } from "../../store/doc";
import { isSending, useOutput } from "../../store/output";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { FieldNumber, lightName } from "./common";
import { applyReport } from "./PointsPanel";
import { useSetup } from "./store";

/**
 * Calibration of the moving heads. Nobody can know from the drawing how a real head was hung: the person points it at
 * three marks on the floor (a fourth is optional), and from those Granvelo works out how it is mounted
 * (`solveCalibration`). The marks are of the show, the same for every head; the heads can be done one after the other, and
 * as soon as something is known of a head it goes near the next mark by itself (`guessHead`).
 * Only that head is lit meanwhile; closing in any way gives the stage back as it was.
 */

/** Marks that are enough; the one after them makes the result a little better. */
const NEEDED = MIN_SAMPLES;

/** Four marks easy to measure: half a metre inside the corners of the stage. */
function marks(doc: GranveloDoc): Vec3[] {
  const { width, depth } = doc.stage;
  const x = Math.max(0.5, Math.round((width / 2 - 0.5) * 10) / 10);
  const far = Math.max(1, Math.round((depth - 0.5) * 10) / 10);
  return [
    { x: -x, y: 0.5, z: 0 },
    { x, y: 0.5, z: 0 },
    { x, y: far, z: 0 },
    { x: -x, y: far, z: 0 },
  ];
}
const markName = (t: TFunc, i: number) => [t("Front, left"), t("Front, right"), t("Back, right"), t("Back, left")][i];

type Aim = { pan: number; tilt: number };
const clamp = (v: number) => Math.min(1, Math.max(0, v));

export function HeadDialog() {
  const id = useSetup((s) => s.headId);
  const f = useDoc((s) => s.doc?.fixtures.find((x) => x.id === id));
  // The light was deleted, or another show opened: nothing to calibrate.
  useEffect(() => {
    if (id && !f) useSetup.getState().openHead(null);
  }, [id, f]);
  /* The whole run, head after head: the stage as it was before the first movement, given back at the end. */
  const run = useRef<Run>({ before: null, started: false, like: null });
  useEffect(() => {
    if (id) return;
    const { before } = run.current;
    run.current = { before: null, started: false, like: null };
    if (before) void giveBack(before);
  }, [id]);
  useEffect(
    () => () => {
      if (run.current.before) void giveBack(run.current.before);
      run.current.before = null;
      useSetup.getState().openHead(null);
    },
    [],
  );
  return f ? <Calibrate key={f.id} fixture={f} run={run.current} /> : null;
}

interface Run {
  before: Uint8Array | null;
  started: boolean;
  /** The last head done: the next one is probably hung like it. */
  like: HeadCalibration | null;
}

const giveBack = (values: Uint8Array) =>
  useOutput
    .getState()
    .setUniverse(values)
    .catch((e) => console.error("[head] restore", e));

function Calibrate({ fixture: f, run }: { fixture: Fixture; run: Run }) {
  const t = useT();
  const lang = useLang();
  const doc = useDoc((s) => s.doc)!;
  const sending = useOutput((s) => isSending(s.status));
  const setup = headSetup(f);
  const [ranges, setRanges] = useState({ panRange: setup.panRange, tiltRange: setup.tiltRange });
  const [places, setPlaces] = useState(() => (doc.headMarks?.length === 4 ? doc.headMarks : marks(doc)));
  const queue = useSetup((s) => s.headQueue);
  const [samples, setSamples] = useState<(HeadSample | null)[]>([null, null, null, null]);
  const [i, setI] = useState(0);
  const [started, setStarted] = useState(run.started);
  /** The person wants the fourth mark too. */
  const [extra, setExtra] = useState(false);
  const total = extra ? places.length : NEEDED;
  const drawn = lightPosition(f, doc);
  /** Where the head should be turned to look at a place, from what is known up to now. */
  const near = (known: readonly HeadSample[], target: Vec3, from: Aim): Aim => {
    const r = known.length >= NEEDED ? solveCalibration(known, drawn, ranges) : null;
    const m = r ? headModel({ ...f, head: { ...ranges, calibration: r.calibration } }, doc) : guessHead(known, drawn, ranges, run.like ?? undefined);
    if (!m) return from;
    const a = aimHead(m, target, from);
    return { pan: a.pan, tilt: a.tilt };
  };
  const [aim, setAim] = useState<Aim>(() => (run.started ? near([], places[0], { pan: 0.5, tilt: 0.5 }) : { pan: 0.5, tilt: 0.5 }));
  const [fine, setFine] = useState(false);
  const done = i >= total;
  const result = useMemo<CalibrationResult | null>(() => (done ? solveCalibration(samples.filter((s): s is HeadSample => !!s), lightPosition(f, doc), ranges) : null), [done, samples, ranges, f, doc]);

  const values = useMemo(() => patchValues(doc, { [f.id]: withHeadPosition(f, whiteRow(f, []), aim) }), [doc, f, aim]);
  useEffect(() => {
    if (!started) return;
    const out = useOutput.getState();
    if (!run.before) run.before = restorePoint(out.under);
    out.setUniverse(values).catch((e) => useUi.getState().showToast(String(e), "error"));
  }, [started, values, sending, run]);
  const close = () => useSetup.getState().openHead(null);
  const start = () => {
    run.started = true;
    setStarted(true);
    setAim(near([], places[0], aim));
  };

  const step = useCallback(
    (pan: number, tilt: number) => setAim((a) => ({ pan: clamp(a.pan + pan / ranges.panRange), tilt: clamp(a.tilt + tilt / ranges.tiltRange) })),
    [ranges],
  );

  const record = () => {
    if (!started || done) return;
    const next = samples.map((s, k) => (k === i ? { ...aim, at: places[i] } : s));
    setSamples(next);
    setI(i + 1);
    // The head goes near the next mark by itself, as soon as something is known of it.
    if (i + 1 < total) setAim(near(next.slice(0, i + 1).filter((s): s is HeadSample => !!s), places[i + 1], aim));
  };

  const latest = useRef({ record, step, fine });
  latest.current = { record, step, fine };

  // Keyboard: arrows move (Shift = slowly), Enter records.
  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.("input, textarea, select")) return;
      const k = e.shiftKey ? 0.2 : 2;
      const by: Record<string, [number, number]> = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] };
      if (by[e.key]) latest.current.step(...by[e.key]);
      else if (e.key === "Enter" && !e.repeat) latest.current.record();
      else return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [started]);

  // Controller, whatever the Settings say: right stick moves, its click slows down, ✕ records.
  useEffect(() => {
    if (!started) return;
    let sticks = { rx: 0, ry: 0 };
    let last = performance.now();
    const stop = pads.listen({
      enabled: () => document.hasFocus(),
      onSticks: (s) => (sticks = s),
      onEvent: (e) => {
        if (e.type !== "press") return;
        if (e.button === "cross") latest.current.record();
        else if (e.button === "r3") setFine((x) => !x);
      },
    });
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!sticks.rx && !sticks.ry) return;
      const s = useSettings.getState().settings;
      const k = (PAD_SPEEDS[s.padSpeed] / (latest.current.fine ? FINE : 1)) * dt;
      latest.current.step((s.padInvertPan ? -1 : 1) * sticks.rx * k, (s.padInvertTilt ? 1 : -1) * sticks.ry * k);
    }, 25);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [started]);

  const save = () => {
    if (!result) return;
    applyReport(t, (d) => setHeadSetup({ ...d, headMarks: places }, f.id, { ...ranges, calibration: result.calibration }));
    run.like = result.calibration;
    useSetup.getState().openHead(queue[0] ?? null, queue.slice(1));
  };
  const fourth = () => {
    setExtra(true);
    setAim(near(samples.filter((s): s is HeadSample => !!s), places[NEEDED], aim));
  };
  const again = () => {
    setExtra(false);
    setSamples([null, null, null, null]);
    setI(0);
  };

  const place = places[i];
  const plan = useMemo(() => ({ stage: doc.stage, trusses: doc.trusses, fixtures: [f], scenery: doc.scenery, points: places.map((p, k) => ({ id: String(k), name: String(k + 1), position: p })) }), [doc, f, places]);
  const model = result && headModel({ ...f, head: { ...ranges, calibration: result.calibration } }, doc);
  const tests = [{ name: t("Centre of the stage"), at: { x: 0, y: doc.stage.depth / 2, z: 0 } }, ...(doc.points ?? []).map((p) => ({ name: p.name, at: p.position }))];
  const poor = !!result && result.calibration.error > POOR_ERROR;
  const side = (x: number) => (x < 0 ? t("{m} m to the left of the centre", { m: fmtNum(Math.abs(x), lang) }) : t("{m} m to the right of the centre", { m: fmtNum(x, lang) }));

  return (
    <Dialog
      title={t("Calibrate light {n} · {name}", { n: f.number, name: lightName(t, f) })}
      icon="pin"
      width={860}
      onClose={close}
      closeLabel={t("Close")}
      footer={
        <>
          <span className="ts-field__hint">{t("Only this light is on meanwhile. When you close, the stage goes back as it was.")}</span>
          <span className="ts-spacer" />
          {done ? (
            <>
              <Button icon="reset" onClick={again}>
                {t("Do it again")}
              </Button>
              <Button variant="primary" icon="check" disabled={!result} onClick={save}>
                {queue.length ? t("Save and go to the next head") : t("Save the calibration")}
              </Button>
            </>
          ) : started ? (
            <Button variant="primary" icon="check" onClick={record}>
              {t("It is on mark {n}", { n: i + 1 })}
            </Button>
          ) : (
            <Button variant="primary" icon="bulb" onClick={start}>
              {t("Turn it on and start")}
            </Button>
          )}
        </>
      }
    >
      <div className="gv-cal">
        <div className="gv-stagebox gv-cal__plan">
          <StageView2D doc={plan} view="plan" values={started ? values : undefined} drawnAim={false} hotPoints={done ? [] : [String(i)]} />
        </div>
        <div className="gv-cal__side">
          {!started ? (
            <>
              <p>{t("Put these marks on the floor of the stage (tape), where the drawing shows them. They are the same for every head: you point each head at them. Three are enough, the fourth makes it a little more precise.")}</p>
              <ol className="gv-cal__marks">
                {places.map((p, k) => (
                  <li key={k}>
                    <span>{markName(t, k)}</span>
                    <FieldNumber value={p.x} min={-50} max={50} unit="m" label={`${markName(t, k)} X`} onCommit={(x) => setPlaces((l) => l.map((q, j) => (j === k ? { ...q, x } : q)))} />
                    <FieldNumber value={p.y} min={-20} max={50} unit="m" label={`${markName(t, k)} Y`} onCommit={(y) => setPlaces((l) => l.map((q, j) => (j === k ? { ...q, y } : q)))} />
                  </li>
                ))}
              </ol>
              <p className="ts-field__hint">{t("X from the centre of the stage (minus = left, seen from the audience), Y from the front edge.")}</p>
              <div className="gv-cal__ranges">
                <label>
                  <span className="ts-label">{t("Pan travel")}</span>
                  <FieldNumber value={ranges.panRange} min={90} max={1080} integer unit="°" label={t("Pan travel")} onCommit={(panRange) => setRanges((r) => ({ ...r, panRange }))} />
                </label>
                <label>
                  <span className="ts-label">{t("Tilt travel")}</span>
                  <FieldNumber value={ranges.tiltRange} min={45} max={540} integer unit="°" label={t("Tilt travel")} onCommit={(tiltRange) => setRanges((r) => ({ ...r, tiltRange }))} />
                </label>
              </div>
              <p className="ts-field__hint">{t("They are in the manual of the head. If you do not know them leave 540° and 270°: at the end Granvelo says if they look wrong.")}</p>
            </>
          ) : !done ? (
            <>
              <div className="gv-cal__now">
                <b>{t("Mark {n} of {total}", { n: i + 1, total })}</b>
                <span>
                  {markName(t, i)}: {side(place.x)}, {t("{m} m from the front edge", { m: fmtNum(place.y, lang) })}
                </span>
              </div>
              <p>{t("Bring the centre of the beam onto the mark, then press the button (or Enter, or ✕ on the controller).")}</p>
              <AimPad aim={aim} onAim={setAim} ranges={ranges} />
              <div className="gv-cal__tools">
                <span className="ts-field__hint">{t("Drag in the square, use the arrows (Shift: slowly) or the right stick.")}</span>
                {fine ? <span className="gv-hud__badge">{t("Fine")}</span> : null}
                {i > 0 ? (
                  <Button variant="sm" icon="undo" onClick={() => setI(i - 1)}>
                    {t("Mark before")}
                  </Button>
                ) : null}
              </div>
              {!sending ? (
                <p className="gv-onstage__error">{t("The output is not connected: the head does not move.")}</p>
              ) : null}
            </>
          ) : result && model ? (
            <>
              <div className={`gv-note${poor ? " gv-note--stop" : ""}`}>
                <Icon name={poor ? "alert" : "check"} size={14} />
                <span>{t("Typical error: {deg}°.", { deg: fmtNum(result.calibration.error, lang) })} {poor ? t("It is a lot: check the marks, the travels and where the light is in the drawing, then do it again.") : t("Good.")}</span>
              </div>
              {result.better ? (
                <div className="gv-note">
                  <span>{t("The readings fit a head with {pan}° of pan and {tilt}° of tilt much better.", { pan: result.better.panRange, tilt: result.better.tiltRange })}</span>
                  <Button variant="sm" onClick={() => setRanges({ panRange: result.better!.panRange, tiltRange: result.better!.tiltRange })}>
                    {t("Use these")}
                  </Button>
                </div>
              ) : null}
              {!extra ? (
                <Button variant="sm" icon="plus" onClick={fourth}>
                  {t("Add the fourth mark (more precise)")}
                </Button>
              ) : null}
              <p>{t("Try it: the head goes to")}</p>
              <div className="gv-cal__tools">
                {tests.map((x, k) => (
                  <Button key={k} variant="sm" icon="pin" onClick={() => setAim(aimHead(model, x.at, aim))}>
                    {x.name || t("Unnamed")}
                  </Button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}

/** A square to point the head with the mouse: across = pan, up = tilt. A drag moves it by little, wherever it starts. */
function AimPad({ aim, onAim, ranges }: { aim: Aim; onAim: (a: Aim) => void; ranges: { panRange: number; tiltRange: number } }) {
  const t = useT();
  const from = useRef<{ x: number; y: number; aim: Aim } | null>(null);
  return (
    <div
      className="gv-cal__pad"
      role="application"
      aria-label={t("Drag to move the head")}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        from.current = { x: e.clientX, y: e.clientY, aim };
      }}
      onPointerMove={(e) => {
        const p = from.current;
        if (!p) return;
        // Half a degree for each pixel, a tenth of that with Shift.
        const k = e.shiftKey ? 0.05 : 0.5;
        onAim({ pan: clamp(p.aim.pan + ((e.clientX - p.x) * k) / ranges.panRange), tilt: clamp(p.aim.tilt - ((e.clientY - p.y) * k) / ranges.tiltRange) });
      }}
      onPointerUp={() => (from.current = null)}
      onPointerCancel={() => (from.current = null)}
    >
      <span className="gv-cal__dot" style={{ left: `${aim.pan * 100}%`, bottom: `${aim.tilt * 100}%` }} />
    </div>
  );
}
