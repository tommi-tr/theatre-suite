import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { padButtonName, pads, useLang, usePadState, useT, type TFunc } from "@theatre-suite/core";
import { Button, Dialog, Icon } from "@theatre-suite/ui";
import { fmtNum } from "../../lib/format";
import { DEFAULT_PAD_MAP, FINE, PAD_SPEEDS, SPOT_SPEEDS, type PadAction } from "../../lib/pad";
import { appFocused } from "../../side/store";
import { restorePoint } from "../../model/check";
import { MIN_SAMPLES, POOR_ERROR, aimHead, guessHead, headModel, headSetup, solveCalibration, withHeadPosition, type CalibrationResult } from "../../model/heads";
import { whiteRow } from "../../model/looks";
import { setHeadSetup } from "../../model/points";
import { moveModelSpot } from "../../model/spot";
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
import { isDynamic } from "@theatre-suite/show-files/granvelo/dynamic";
import { useDesk } from "../../store/desk";

/**
 * Calibration of the moving heads. Nobody can know from the drawing how a real head was hung: the person points it at
 * three corners of the stage (the fourth is optional), and from those Granvelo works out how it is mounted
 * (`solveCalibration`). Other places can be used where a corner cannot be seen, the same for every head of the show. The
 * heads can be done one after the other, and as soon as something is known of a head it goes near the next corner by
 * itself (`guessHead`), and the stick of the controller moves its spot as in the Desk instead of pan and tilt.
 * Only that head is lit meanwhile; closing in any way gives the stage back as it was.
 */

/** Marks that are enough; the one after them makes the result a little better. */
const NEEDED = MIN_SAMPLES;

/** The corners of the stage: everybody sees where they are, nothing to measure. */
function corners({ stage: { width, depth } }: GranveloDoc, inside = 0): Vec3[] {
  const x = width / 2 - inside;
  return [
    { x: -x, y: inside, z: 0 },
    { x, y: inside, z: 0 },
    { x, y: depth - inside, z: 0 },
    { x: -x, y: depth - inside, z: 0 },
  ];
}
const samePlaces = (a: readonly Vec3[], b: readonly Vec3[]) => a.every((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y) < 0.06);
/** The places of the show, if it has its own (the marks Granvelo 0.8 and 0.9 proposed, half a metre inside, do not count). */
const placesOf = (doc: GranveloDoc) => (doc.headMarks?.length === 4 && !samePlaces(doc.headMarks, corners(doc, 0.5)) ? doc.headMarks : corners(doc));
const markName = (t: TFunc, i: number) => [t("Front left corner"), t("Front right corner"), t("Back right corner"), t("Back left corner")][i];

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

/** The stage as it was; a dynamic memory was moving, so the desk sends it again instead of a still picture of it. */
const giveBack = (values: Uint8Array) =>
  useDesk.getState().active && isDynamic(useDesk.getState())
    ? useDesk.getState().resend()
    : void useOutput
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
  const [places, setPlaces] = useState(() => placesOf(doc));
  const usual = samePlaces(places, corners(doc));
  const queue = useSetup((s) => s.headQueue);
  const [samples, setSamples] = useState<(HeadSample | null)[]>([null, null, null, null]);
  const [i, setI] = useState(0);
  const [started, setStarted] = useState(run.started);
  /** The person wants the fourth mark too. */
  const [extra, setExtra] = useState(false);
  const total = extra ? places.length : NEEDED;
  const drawn = lightPosition(f, doc);
  /** How the head seems to be mounted, from the corners done; null = nothing is known yet. */
  const modelFrom = (known: readonly HeadSample[]) => {
    const r = known.length >= NEEDED ? solveCalibration(known, drawn, ranges) : null;
    return r ? headModel({ ...f, head: { ...ranges, calibration: r.calibration } }, doc) : guessHead(known, drawn, ranges, run.like ?? undefined);
  };
  /** Where the head should be turned to look at a place, from what is known up to now. */
  const near = (known: readonly HeadSample[], target: Vec3, from: Aim): Aim => {
    const m = modelFrom(known);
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

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const model = useMemo(() => (started ? modelFrom(samples.slice(0, i).filter((s): s is HeadSample => !!s)) : null), [started, samples, i, ranges]);
  const before = () => i > 0 && setI(i - 1);
  const latest = useRef({ record, step, fine, model, before, aim });
  latest.current = { record, step, fine, model, before, aim };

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

  // Controller (also when it is off in the Settings), with the buttons it has in the Desk: GO records, "fine" slows down,
  // "light before" goes back, the arrows move pan and tilt; the right stick moves the spot as soon as the head is known.
  useEffect(() => {
    if (!started) return;
    let sticks = { rx: 0, ry: 0 };
    let last = performance.now();
    let spot: ReturnType<typeof moveModelSpot> | undefined;
    const stop = pads.listen({
      enabled: appFocused,
      onSticks: (s) => (sticks = s),
      onEvent: (e) => {
        if (e.type !== "press") return;
        if (e.button === padFor("go")) latest.current.record();
        else if (e.button === padFor("fine")) setFine((x) => !x);
        else if (e.button === padFor("lightPrev")) latest.current.before();
      },
    });
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const { padSpeed } = useSettings.getState().settings;
      const { fine: slow, step: turn, model: m } = latest.current;
      const share = dt / (slow ? FINE : 1);
      const { down } = pads.getState();
      const held = (a: PadAction) => (appFocused() && down.includes(padFor(a)!) ? 1 : 0);
      const [pan, tilt] = [held("faderNext") - held("faderPrev"), held("faderUp") - held("faderDown")];
      if (pan || tilt) turn(pan * NUDGE * share, tilt * NUDGE * share);
      if (!sticks.rx && !sticks.ry) {
        spot = undefined;
        return;
      }
      if (!m) return turn(sticks.rx * PAD_SPEEDS[padSpeed] * share, -sticks.ry * PAD_SPEEDS[padSpeed] * share);
      const by = { x: sticks.rx * SPOT_SPEEDS[padSpeed] * share, y: -sticks.ry * SPOT_SPEEDS[padSpeed] * share };
      spot = moveModelSpot(m, latest.current.aim, by, dt, spot);
      latest.current.aim = { pan: spot.pan, tilt: spot.tilt };
      setAim(latest.current.aim);
    }, 25);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [started]);

  const save = () => {
    if (!result) return;
    applyReport(t, (d) => setHeadSetup({ ...d, headMarks: usual ? undefined : places }, f.id, { ...ranges, calibration: result.calibration }));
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
  const solved = result && headModel({ ...f, head: { ...ranges, calibration: result.calibration } }, doc);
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
              {t("It is on the corner")}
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
              <p>{t("You point the head at the corners of the stage, one after the other: nothing to put on the floor. Three are enough, the fourth makes it a little more precise.")}</p>
              <p className="gv-note">
                <Icon name="info" size={14} />
                <span>{t("In the drawing the stage is {w} × {d} m. If the real one is different, correct it first in the Stage page: the calibration counts on it.", { w: fmtNum(doc.stage.width, lang), d: fmtNum(doc.stage.depth, lang) })}</span>
              </p>
              <details className="gv-cal__other" open={!usual}>
                <summary>{t("A corner cannot be seen? Use other places")}</summary>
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
              {!usual ? (
                <Button variant="sm" icon="reset" onClick={() => setPlaces(corners(doc))}>
                  {t("Use the corners")}
                </Button>
              ) : null}
              </details>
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
                <b>
                  {markName(t, i)} · {t("{n} of {total}", { n: i + 1, total })}
                </b>
                <span>{usual ? t("Left and right as seen from the audience.") : `${side(place.x)}, ${t("{m} m from the front edge", { m: fmtNum(place.y, lang) })}`}</span>
              </div>
              <p>{t("Bring the centre of the beam onto the corner, then press the button below or Enter.")}</p>
              <AimPad aim={aim} onAim={setAim} ranges={ranges} />
              <div className="gv-cal__tools">
                <span className="ts-field__hint">{t("Drag in the square, or use the arrows of the keyboard (Shift: slowly).")}</span>
                {fine ? <span className="gv-hud__badge">{t("Fine")}</span> : null}
                {i > 0 ? (
                  <Button variant="sm" icon="undo" onClick={before}>
                    {t("Corner before")}
                  </Button>
                ) : null}
              </div>
              <PadRules known={!!model} />
              {!sending ? (
                <p className="gv-onstage__error">{t("The output is not connected: the head does not move.")}</p>
              ) : null}
            </>
          ) : result && solved ? (
            <>
              <div className={`gv-note${poor ? " gv-note--stop" : ""}`}>
                <Icon name={poor ? "alert" : "check"} size={14} />
                <span>{t("Typical error: {deg}°.", { deg: fmtNum(result.calibration.error, lang) })} {poor ? t("It is a lot: check the corners, the measures of the stage, the travels and where the light is in the drawing, then do it again.") : t("Good.")}</span>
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
                  {t("Add the fourth corner (more precise)")}
                </Button>
              ) : null}
              <p>{t("Try it: the head goes to")}</p>
              <div className="gv-cal__tools">
                {tests.map((x, k) => (
                  <Button key={k} variant="sm" icon="pin" onClick={() => setAim(aimHead(solved, x.at, aim))}>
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

/** The button of a command of the Desk (the usual one if it has none). */
const padFor = (a: PadAction) => useSettings.getState().settings.padMap[a] ?? DEFAULT_PAD_MAP[a];
/** Degrees per second with an arrow held. */
const NUDGE = 8;

/** What the controller does here, with its own button names. Nothing when there is none. */
function PadRules({ known }: { known: boolean }) {
  const t = useT();
  useSettings((s) => s.settings.padMap);
  const { pad } = usePadState();
  if (!pad) return null;
  const name = (a: PadAction) => padButtonName(padFor(a)!, pad.kind);
  return (
    <div className="gv-cal__rules">
      <b>{t("With the controller")}</b>
      <ul>
        <li>{known ? t("Right stick: moves the spot as in the Desk, right is right and down is towards the audience.") : t("Right stick: turns pan and tilt. From the third corner it moves the spot as in the Desk.")}</li>
        <li>{t("{a} {b} {c} {d}: small steps of pan and tilt.", { a: name("faderPrev"), b: name("faderNext"), c: name("faderUp"), d: name("faderDown") })}</li>
        <li>{t("{a}: slow movements. {b}: it is on the corner. {c}: corner before.", { a: name("fine"), b: name("go"), c: name("lightPrev") })}</li>
      </ul>
    </div>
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
