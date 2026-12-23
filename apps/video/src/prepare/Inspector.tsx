import { useEffect, useMemo, useState } from "react";
import { formatTime, useT } from "@theatre-suite/core";
import { Button, Icon, NumberField, Segmented, Switch, confirmYesNo } from "@theatre-suite/ui";
import { COLOR_KEYS, defaultLook, isGroup, isNeutral, LAYERS, NEUTRAL, stepLength, textName, TRANSITIONS, type Color, type ColorKey, type Group, type LayerId, type Look, type Play, type Show, type Step, type Transition, type TransitionType } from "@theatre-suite/projection";
import { patchGroup, patchSteps, selectedSteps, ungroup } from "../model/edit";
import { KIND_ICON, kindName, layerName, outputName, stepName, styleName, transitionName } from "../lib/labels";
import { addLive, chooseSafety, pickFiles, replaceMedia } from "../lib/importer";
import { useMedia } from "../lib/media";
import { refreshSlides, SLIDE_EXT, useSlideChanges } from "../lib/slides";
import { isTauri } from "../lib/api";
import { useDoc } from "../store/doc";
import { useUi } from "../store/ui";
import { ColorField, Row, Seconds, Section, Slide } from "./fields";
import { StyleEditor } from "./StyleEditor";

type Edit = (fn: (s: Step) => Step, key?: string) => void;

/** The panel on the right: what is selected, or the settings of the whole show. */
export function Inspector() {
  const t = useT();
  const show = useDoc((s) => s.show!);
  const selected = useUi((s) => s.selected);
  const [tab, setTab] = useState<"step" | "show">("step");
  const steps = useMemo(() => selectedSteps(show, selected), [show, selected]);
  const group = selected.length === 1 ? show.entries.find((e): e is Group => e.id === selected[0] && isGroup(e)) : undefined;
  useEffect(() => {
    if (selected.length) setTab("step");
  }, [selected]);
  return (
    <aside className="vd-side" aria-label={t("Settings of the step")}>
      <div className="vd-side__tabs">
        <Segmented
          small
          ariaLabel={t("What to set")}
          value={tab}
          onChange={setTab}
          options={[
            { value: "step", label: group ? t("Group") : steps.length > 1 ? t("{n} steps", { n: steps.length }) : t("Step") },
            { value: "show", label: t("Whole show") },
          ]}
        />
      </div>
      <div className="vd-side__body">
        {tab === "show" ? <ShowPanel show={show} /> : group ? <GroupPanel group={group} show={show} /> : steps.length ? <StepPanel key={selected.join()} steps={steps} show={show} /> : <p className="vd-side__none">{t("Choose a step of the list to set how it looks and when it moves on.")}</p>}
      </div>
    </aside>
  );
}

/* ---------------- a step (or several) ---------------- */

function StepPanel({ steps, show }: { steps: Step[]; show: Show }) {
  const t = useT();
  const ids = steps.map((s) => s.id);
  const one = steps.length === 1 ? steps[0]! : null;
  const s = steps[0]!;
  const sameKind = steps.every((x) => x.kind === s.kind);
  const edit: Edit = (fn, key) => useDoc.getState().change((d) => patchSteps(d, ids, fn), key && `${key}:${ids.join()}`);
  const picture = steps.every((x) => ["image", "video", "camera"].includes(x.kind));
  return (
    <>
      {one ? (
        <div className="vd-side__name">
          <span className="vd-side__kind" title={kindName(t, one.kind)}>
            <Icon name={KIND_ICON[one.kind]} size={15} />
          </span>
          <input className="ts-input" value={one.name} maxLength={200} placeholder={stepName(t, one)} aria-label={t("Name")} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }), "name")} />
        </div>
      ) : null}
      {sameKind ? <Content s={s} one={!!one} show={show} edit={edit} /> : null}
      <Section id="enter" title={t("How it comes in")} icon="crossfade" note={transitionText(t, s.transition ?? show.transition)}>
        <TransitionFields value={s.transition} fallback={show.transition} onChange={(transition, key) => edit((x) => ({ ...x, transition }), key)} />
      </Section>
      <Section id="next" title={t("What comes after")} icon="toEnd" note={s.follow ? t("By itself") : t("Waits for the GO")}>
        <FollowFields s={s} edit={edit} />
        <Row label={t("Skip it")} hint={t("It stays in the list but the GO passes over it.")}>
          <Switch checked={s.skip} label={t("Skip it")} onChange={(skip) => edit((x) => ({ ...x, skip }))} />
        </Row>
      </Section>
      {s.kind !== "live" ? (
        <Section id="where" title={t("Where")} icon="layers" note={layerName(t, s.layer)} open={s.kind !== "image" || s.layer !== "background" || show.outputs.length > 1}>
          <LayerFields s={s} show={show} edit={edit} />
        </Section>
      ) : null}
      {picture ? (
        <>
          <Section id="look" title={t("Position and cut")} icon="frame" open={false} note={JSON.stringify(s.look) === JSON.stringify(defaultLook()) ? "" : t("changed")}>
            <LookFields look={s.look} edit={edit} />
          </Section>
          <Section id="color" title={t("Colours")} icon="sliders" open={false} note={isNeutral(s.color ?? show.color) ? "" : t("changed")}>
            <ColorFields s={s} show={show} edit={edit} />
          </Section>
        </>
      ) : null}
    </>
  );
}

type T = ReturnType<typeof useT>;
const transitionText = (t: T, x: Transition) => (x.type === "cut" ? t("Cut") : `${transitionName(t, x.type)} · ${x.duration} s`);

function TransitionFields({ value, fallback, onChange }: { value: Transition | null; fallback?: Transition; onChange: (v: Transition | null, key?: string) => void }) {
  const t = useT();
  const shown = value ?? fallback!;
  return (
    <>
      <Row label={t("Transition")}>
        <select className="ts-select" aria-label={t("Transition")} value={value ? value.type : "show"} onChange={(e) => onChange(e.target.value === "show" ? null : { type: e.target.value as TransitionType, duration: shown.duration || 1 })}>
          {fallback ? <option value="show">{t("As the show · {name}", { name: transitionText(t, fallback) })}</option> : null}
          {TRANSITIONS.map((x) => (
            <option key={x} value={x}>
              {transitionName(t, x)}
            </option>
          ))}
        </select>
      </Row>
      {value && value.type !== "cut" ? <Slide label={t("Duration")} value={value.duration} min={0.1} max={10} step={0.1} def={1} unit=" s" onChange={(duration) => onChange({ ...value, duration }, "duration")} /> : null}
    </>
  );
}

function FollowFields({ s, edit }: { s: Step; edit: Edit }) {
  const t = useT();
  const hasEnd = stepLength(s) !== null;
  const mode = !s.follow ? "go" : s.follow.when === "end" && hasEnd ? "end" : "after";
  return (
    <>
      <Row label={t("The next one")}>
        <select className="ts-select" aria-label={t("The next one")} value={mode} onChange={(e) => edit((x) => ({ ...x, follow: e.target.value === "go" ? null : { when: e.target.value as "after" | "end", seconds: e.target.value === "end" ? 0 : (x.follow?.seconds || 5) } }))}>
          <option value="go">{t("Waits for the GO")}</option>
          <option value="after">{t("Comes by itself after…")}</option>
          {hasEnd ? <option value="end">{t("Comes by itself at the end")}</option> : null}
        </select>
      </Row>
      {s.follow ? (
        <Row label={mode === "end" ? t("Seconds after the end") : t("Seconds")}>
          <Seconds label={t("Seconds")} value={s.follow.seconds} max={36000} onChange={(seconds) => edit((x) => (x.follow ? { ...x, follow: { ...x.follow, seconds } } : x))} />
        </Row>
      ) : null}
    </>
  );
}

function LayerFields({ s, show, edit }: { s: Step; show: Show; edit: Edit }) {
  const t = useT();
  const all = s.outputs === null;
  return (
    <>
      <Row label={t("Layer")}>
        <Segmented<LayerId> small ariaLabel={t("Layer")} value={s.layer} onChange={(layer) => edit((x) => ({ ...x, layer }))} options={LAYERS.map((l) => ({ value: l, label: layerName(t, l) }))} />
      </Row>
      <p className="vd-hint">{s.layer === "background" ? t("It takes the place of what is on the screen.") : t("It goes over the background, which stays where it is.")}</p>
      {s.layer === "background" ? (
        <Row label={t("Keep what is above")} hint={t("Texts and pictures above stay when this comes in. Normally they go away.")}>
          <Switch checked={s.keepAbove} label={t("Keep what is above")} onChange={(keepAbove) => edit((x) => ({ ...x, keepAbove }))} />
        </Row>
      ) : null}
      {show.outputs.filter((o) => o.shows === "program").length > 1 ? (
        <Row label={t("On which screens")}>
          <span className="vd-outs">
            {show.outputs
              .filter((o) => o.shows === "program")
              .map((o) => {
                const on = all || s.outputs!.includes(o.id);
                return (
                  <label key={o.id} className="vd-check">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() =>
                        edit((x) => {
                          const ids = show.outputs.filter((p) => p.shows === "program").map((p) => p.id);
                          const next = ids.filter((i) => (i === o.id ? !on : x.outputs === null || x.outputs.includes(i)));
                          return next.length === 0 ? x : { ...x, outputs: next.length === ids.length ? null : next };
                        })
                      }
                    />
                    {outputName(t, o, show.outputs)}
                  </label>
                );
              })}
          </span>
        </Row>
      ) : null}
    </>
  );
}

function LookFields({ look: l, edit }: { look: Look; edit: Edit }) {
  const t = useT();
  const set = (patch: Partial<Look>, key?: string) => edit((x) => ({ ...x, look: { ...x.look, ...patch } }), key);
  const crop = (side: keyof Look["crop"], label: string) => <Slide label={label} value={Math.round(l.crop[side] * 100)} min={0} max={90} def={0} unit="%" onChange={(v) => edit((x) => ({ ...x, look: { ...x.look, crop: { ...x.look.crop, [side]: v / 100 } } }), `crop-${side}`)} />;
  return (
    <>
      <Row label={t("In the screen")}>
        <Segmented
          small
          ariaLabel={t("In the screen")}
          value={l.fit}
          onChange={(fit) => set({ fit })}
          options={[
            { value: "contain", label: t("Whole") },
            { value: "fill", label: t("Fill") },
            { value: "stretch", label: t("Stretch") },
          ]}
        />
      </Row>
      <Slide label={t("Size")} value={Math.round(l.scale * 100)} min={5} max={400} def={100} unit="%" onChange={(v) => set({ scale: v / 100 }, "scale")} />
      <Slide label={t("Left – right")} value={Math.round(l.x * 1000) / 10} min={-100} max={100} step={0.5} def={0} unit="%" onChange={(v) => set({ x: v / 100 }, "x")} />
      <Slide label={t("Up – down")} value={Math.round(l.y * 1000) / 10} min={-100} max={100} step={0.5} def={0} unit="%" onChange={(v) => set({ y: v / 100 }, "y")} />
      <Slide label={t("Rotation")} value={l.rotation} min={-180} max={180} def={0} unit="°" onChange={(rotation) => set({ rotation }, "rot")} />
      <Slide label={t("Opacity")} value={Math.round(l.opacity * 100)} min={0} max={100} def={100} unit="%" onChange={(v) => set({ opacity: v / 100 }, "opacity")} />
      <Row label={t("Mirror")}>
        <label className="vd-check">
          <input type="checkbox" checked={l.flipH} onChange={() => set({ flipH: !l.flipH })} />
          {t("Horizontal")}
        </label>
        <label className="vd-check">
          <input type="checkbox" checked={l.flipV} onChange={() => set({ flipV: !l.flipV })} />
          {t("Vertical")}
        </label>
      </Row>
      <div className="ts-label vd-sub">{t("Cut the borders")}</div>
      {crop("left", t("Left"))}
      {crop("right", t("Right"))}
      {crop("top", t("Top"))}
      {crop("bottom", t("Bottom"))}
      <Button variant="sm" icon="reset" onClick={() => set(defaultLook())}>
        {t("As it was")}
      </Button>
    </>
  );
}

const colorLabel = (t: T, k: ColorKey) => (k === "brightness" ? t("Brightness") : k === "contrast" ? t("Contrast") : k === "temperature" ? t("Cold – warm") : t("Saturation"));

function ColorSliders({ value, onChange }: { value: Color; onChange: (k: ColorKey, v: number) => void }) {
  const t = useT();
  return (
    <>
      {COLOR_KEYS.map((k) => (
        <Slide key={k} label={colorLabel(t, k)} value={value[k]} min={-100} max={100} def={0} onChange={(v) => onChange(k, v)} />
      ))}
    </>
  );
}

function ColorFields({ s, show, edit }: { s: Step; show: Show; edit: Edit }) {
  const t = useT();
  const own = s.color !== null;
  const c = s.color ?? show.color;
  const change = useDoc.getState().change;
  return (
    <>
      <Row label={t("Change")}>
        <Segmented
          small
          ariaLabel={t("Change")}
          value={own ? "one" : "all"}
          onChange={(v) => edit((x) => ({ ...x, color: v === "one" ? (x.color ?? { ...show.color }) : null }))}
          options={[
            { value: "all", label: t("All") },
            { value: "one", label: t("Only this") },
          ]}
        />
      </Row>
      <ColorSliders value={c} onChange={(k, v) => (own ? edit((x) => ({ ...x, color: { ...(x.color ?? show.color), [k]: v } }), `color-${k}`) : change((d) => ({ ...d, color: { ...d.color, [k]: v } }), `color-all-${k}`))} />
      {isNeutral(c) ? null : (
        <Button variant="sm" icon="reset" onClick={() => (own ? edit((x) => ({ ...x, color: { ...NEUTRAL } })) : change((d) => ({ ...d, color: { ...NEUTRAL } })))}>
          {t("As it was")}
        </Button>
      )}
    </>
  );
}

/* ---------------- what is inside ---------------- */

function Content({ s, one, show, edit }: { s: Step; one: boolean; show: Show; edit: Edit }) {
  const t = useT();
  switch (s.kind) {
    case "image":
      return one ? (
        <div className="vd-side__file">
          <span className="ts-muted ts-ellipsis">{s.slide ? t("Slide {n}", { n: s.slide.number }) : s.image ? `${s.image.width} × ${s.image.height}` : t("No image")}</span>
          {s.slide ? null : (
            <Button variant="sm" onClick={() => void replaceMedia(t, s.id, "image")}>
              {t("Replace…")}
            </Button>
          )}
        </div>
      ) : null;
    case "video":
      return <VideoFields s={s} one={one} edit={edit} />;
    case "text":
      return <TextFields s={s} one={one} show={show} edit={edit} />;
    case "color":
      return <FillFields s={s} edit={edit} />;
    case "timer":
      return <TimerFields s={s} show={show} edit={edit} />;
    case "camera":
      return one ? <CameraFields s={s} edit={edit} /> : null;
    case "live":
      return one ? <LiveFields s={s} /> : null;
    case "black":
      return <p className="vd-hint vd-side__pad">{t("Everything goes black, with the transition chosen here.")}</p>;
  }
}

function VideoFields({ s, one, edit }: { s: Step; one: boolean; edit: Edit }) {
  const t = useT();
  const p = s.play!;
  const url = useMedia((m) => (s.video ? m.urls[`file:${s.video.path}`] : undefined));
  const length = s.video?.duration ?? 0;
  const set = (patch: Partial<Play>, key?: string) => edit((x) => (x.play ? { ...x, play: { ...x.play, ...patch } } : x), key);
  return (
    <Section id="video" title={t("Video")} icon="video">
      {one && s.video ? (
        <>
          <div className="vd-side__file">
            <span className="ts-muted ts-ellipsis" title={s.video.path}>
              {s.video.path}
            </span>
            <Button variant="sm" onClick={() => void replaceMedia(t, s.id, "video")}>
              {t("Replace…")}
            </Button>
          </div>
          {url && length > 0 ? <TrimBar url={url} length={length} play={p} onChange={set} /> : null}
        </>
      ) : null}
      <Row label={t("At the end")}>
        <Segmented
          small
          ariaLabel={t("At the end")}
          value={p.end}
          onChange={(end) => set({ end })}
          options={[
            { value: "hold", label: t("Stays still") },
            { value: "black", label: t("Black") },
            { value: "loop", label: t("Again") },
          ]}
        />
      </Row>
      <Slide label={t("Volume")} value={Math.round(p.volume * 100)} min={0} max={100} def={100} unit="%" onChange={(v) => set({ volume: v / 100 }, "volume")} />
      <Slide label={t("Speed")} value={Math.round(p.speed * 100)} min={25} max={200} step={5} def={100} unit="%" onChange={(v) => set({ speed: v / 100 }, "speed")} />
      <Row label={t("Fade in – out")} hint={t("Of the sound; at the end also of the picture, when it goes to black.")}>
        <Seconds label={t("Fade in")} value={p.fadeIn} max={30} onChange={(fadeIn) => set({ fadeIn })} />
        <Seconds label={t("Fade out")} value={p.fadeOut} max={30} onChange={(fadeOut) => set({ fadeOut })} />
      </Row>
    </Section>
  );
}

/** Start and end of a video: the bar is the whole file, the picture follows the handle being moved. */
function TrimBar({ url, length, play: p, onChange }: { url: string; length: number; play: Play; onChange: (patch: Partial<Play>, key?: string) => void }) {
  const t = useT();
  const [at, setAt] = useState<number | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const end = p.out ?? length;
  const shown = at ?? p.in;
  useEffect(() => {
    if (video) video.currentTime = Math.min(shown, Math.max(0, length - 0.05));
  }, [video, shown, length]);
  const round = (v: number) => Math.round(v * 20) / 20;
  const move = (which: "in" | "out", v: number) => {
    const x = round(which === "in" ? Math.min(Math.max(0, v), end - 0.2) : Math.max(Math.min(length, v), p.in + 0.2));
    setAt(x);
    onChange(which === "in" ? { in: x } : { out: x >= length - 0.05 ? null : x }, `trim-${which}`);
  };
  const handle = (which: "in" | "out", v: number, label: string) => (
    <button
      type="button"
      className="vd-trim__h"
      data-which={which}
      style={{ left: `${(v / length) * 100}%` }}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={length}
      aria-valuenow={v}
      aria-valuetext={formatTime(v, true)}
      onKeyDown={(e) => {
        const d = e.key === "ArrowLeft" ? -0.1 : e.key === "ArrowRight" ? 0.1 : 0;
        if (d) (e.preventDefault(), move(which, v + d * (e.shiftKey ? 10 : 1)));
      }}
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const b = e.currentTarget.parentElement!.getBoundingClientRect();
        move(which, ((e.clientX - b.left) / b.width) * length);
      }}
    />
  );
  return (
    <div className="vd-trim">
      <video ref={setVideo} src={url} muted preload="auto" playsInline />
      <div className="vd-trim__bar">
        <span className="vd-trim__in" style={{ left: `${(p.in / length) * 100}%`, right: `${100 - (end / length) * 100}%` }} />
        {handle("in", p.in, t("Start"))}
        {handle("out", end, t("End"))}
      </div>
      <div className="vd-trim__t">
        <span>
          {t("Start")} <NumberField className="vd-num" label={t("Start")} value={p.in} text={formatTime(p.in, true)} min={0} max={length} onCommit={(v) => move("in", v)} />
        </span>
        <span>
          {t("End")} <NumberField className="vd-num" label={t("End")} value={end} text={formatTime(end, true)} min={0} max={length} onCommit={(v) => move("out", v)} />
        </span>
      </div>
    </div>
  );
}

function StyleRow({ value, show, onChange }: { value: string; show: Show; onChange: (id: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const style = show.textStyles.find((x) => x.id === value) ?? show.textStyles[0]!;
  return (
    <>
      <Row label={t("Style")}>
        <select className="ts-select" aria-label={t("Style")} value={style.id} onChange={(e) => onChange(e.target.value)}>
          {show.textStyles.map((x) => (
            <option key={x.id} value={x.id}>
              {styleName(t, x)}
            </option>
          ))}
        </select>
        <Button variant="sm" iconOnly icon="sliders" on={open} aria-label={t("Change the style")} title={t("Change the style")} aria-expanded={open} onClick={() => setOpen(!open)} />
      </Row>
      {open ? <StyleEditor style={style} show={show} onPick={onChange} /> : null}
    </>
  );
}

function TextFields({ s, one, show, edit }: { s: Step; one: boolean; show: Show; edit: Edit }) {
  const t = useT();
  return (
    <Section id="text" title={t("Text")} icon="type">
      {one ? <textarea className="ts-input vd-area" rows={4} value={s.text!.text} placeholder={t("Empty: takes the text away")} aria-label={t("Text")} onChange={(e) => edit((x) => ({ ...x, name: !x.name || x.name === textName(x.text!.text) ? textName(e.target.value) : x.name, text: { ...x.text!, text: e.target.value } }), "text")} /> : null}
      <StyleRow value={s.text!.style} show={show} onChange={(style) => edit((x) => (x.text ? { ...x, text: { ...x.text, style } } : x))} />
    </Section>
  );
}

function FillFields({ s, edit }: { s: Step; edit: Edit }) {
  const t = useT();
  const f = s.fill!;
  const two = f.colors.length > 1;
  const set = (patch: Partial<NonNullable<Step["fill"]>>, key?: string) => edit((x) => (x.fill ? { ...x, fill: { ...x.fill, ...patch } } : x), key);
  return (
    <Section id="fill" title={t("Colour")} icon="droplet">
      <Row label={two ? t("From") : t("Colour")}>
        <ColorField label={t("Colour")} value={f.colors[0]!} onChange={(c) => set({ colors: [c, ...f.colors.slice(1)] }, "c0")} />
      </Row>
      <Row label={t("Shaded")}>
        <Switch checked={two} label={t("Shaded")} onChange={(on) => set({ colors: on ? [f.colors[0]!, "#000000"] : [f.colors[0]!] })} />
      </Row>
      {two ? (
        <>
          <Row label={t("To")}>
            <ColorField label={t("To")} value={f.colors[1]!} onChange={(c) => set({ colors: [f.colors[0]!, c, ...f.colors.slice(2)] }, "c1")} />
          </Row>
          <Slide label={t("Direction")} value={f.angle} min={0} max={360} step={5} def={180} unit="°" onChange={(angle) => set({ angle }, "angle")} />
        </>
      ) : null}
    </Section>
  );
}

function TimerFields({ s, show, edit }: { s: Step; show: Show; edit: Edit }) {
  const t = useT();
  const v = s.timer!;
  return (
    <Section id="timer" title={t("Timer")} icon="clock">
      <Row label={t("It shows")}>
        <Segmented
          small
          ariaLabel={t("It shows")}
          value={v.mode}
          onChange={(mode) => edit((x) => (x.timer ? { ...x, timer: { ...x.timer, mode } } : x))}
          options={[
            { value: "down", label: t("Countdown") },
            { value: "up", label: t("Stopwatch") },
            { value: "clock", label: t("Clock") },
          ]}
        />
      </Row>
      {v.mode === "down" ? (
        <Row label={t("From")} hint={t("Minutes and seconds: 15:00")}>
          <NumberField className="vd-num" label={t("From")} value={v.seconds} text={formatTime(v.seconds)} min={1} max={86400} onCommit={(seconds) => edit((x) => (x.timer ? { ...x, timer: { ...x.timer, seconds: Math.round(seconds) } } : x))} />
        </Row>
      ) : null}
      <StyleRow value={v.style} show={show} onChange={(style) => edit((x) => (x.timer ? { ...x, timer: { ...x.timer, style } } : x))} />
    </Section>
  );
}

function CameraFields({ s, edit }: { s: Step; edit: Edit }) {
  const t = useT();
  const [list, setList] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const read = () => void navigator.mediaDevices?.enumerateDevices().then((d) => setList(d.filter((x) => x.kind === "videoinput")), () => {});
    // The names are known only after the camera was allowed once: the preview of this step asks it.
    read();
    const again = setTimeout(read, 2000);
    navigator.mediaDevices?.addEventListener?.("devicechange", read);
    return () => {
      clearTimeout(again);
      navigator.mediaDevices?.removeEventListener?.("devicechange", read);
    };
  }, []);
  const c = s.camera!;
  const known = list.some((d) => d.deviceId === c.deviceId);
  return (
    <Section id="camera" title={t("Camera")} icon="camera">
      <Row label={t("Which one")}>
        <select className="ts-select" aria-label={t("Which one")} value={c.deviceId} onChange={(e) => edit((x) => ({ ...x, camera: { deviceId: e.target.value, label: list.find((d) => d.deviceId === e.target.value)?.label ?? "" } }))}>
          <option value="">{t("The first one found")}</option>
          {c.deviceId && !known ? <option value={c.deviceId}>{t("{name} (not connected)", { name: c.label || t("Camera") })}</option> : null}
          {list
            .filter((d) => d.deviceId)
            .map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || t("Camera {n}", { n: i + 1 })}
              </option>
            ))}
        </select>
      </Row>
      <p className="vd-hint">{t("Webcams and HDMI capture sticks appear here. The sound of the camera is not used.")}</p>
    </Section>
  );
}

function LiveFields({ s }: { s: Step }) {
  const t = useT();
  return (
    <div className="vd-side__pad">
      <div className="vd-side__file">
        <span className="ts-muted ts-ellipsis" title={s.live?.path}>
          {s.live?.path || t("No file")}
        </span>
        {s.live?.path ? null : (
          <Button variant="sm" onClick={() => void addLive(t)}>
            {t("Choose…")}
          </Button>
        )}
      </div>
      <p className="vd-hint">{t("PowerPoint itself shows it on the screen, with its animations: every GO is a click. After the last slide the show goes on with the next step. It needs PowerPoint for Windows.")}</p>
    </div>
  );
}

/* ---------------- a group ---------------- */

function GroupPanel({ group: g, show }: { group: Group; show: Show }) {
  const t = useT();
  const set = (patch: Partial<Group>, key?: string) => useDoc.getState().change((d) => patchGroup(d, g.id, patch), key && `${key}:${g.id}`);
  const changed = useSlideChanges((s) => s.changed.includes(g.id));
  const missing = useSlideChanges((s) => s.missing.includes(g.id));
  const edit: Edit = (fn, key) => useDoc.getState().change((d) => patchSteps(d, [g.id], fn), key && `${key}:${g.id}`);
  const s = g.steps[0];
  const other = async () => {
    const [f] = await pickFiles(t("Choose a PowerPoint or a PDF"), t("Presentations"), isTauri ? SLIDE_EXT : ["pdf"], false);
    if (f) await refreshSlides(t, g.id, f);
  };
  return (
    <>
      <div className="vd-side__name">
        <span className="vd-side__kind">
          <Icon name={g.source ? "slides" : "folder"} size={15} />
        </span>
        <input className="ts-input" value={g.name} maxLength={200} placeholder={t("Group")} aria-label={t("Name")} onChange={(e) => set({ name: e.target.value }, "name")} />
      </div>
      {g.source ? (
        <Section id="source" title={t("Presentation")} icon="slides">
          <div className="ts-ellipsis ts-muted" title={g.source.path}>
            {g.source.path}
          </div>
          {changed ? <p className="vd-hint vd-hint--warn">{t("The file changed since the slides were made.")}</p> : missing ? <p className="vd-hint">{t("The file is not here any more: the slides are in the show and work all the same.")}</p> : null}
          <div className="vd-btns">
            {isTauri && !missing ? (
              <Button variant={changed ? "primary" : "tool"} icon="sync" title={t("What you set on each slide stays")} onClick={() => void refreshSlides(t, g.id)}>
                {t("Update slides")}
              </Button>
            ) : null}
            <Button onClick={() => void other()}>{t("Another file…")}</Button>
          </div>
        </Section>
      ) : null}
      <Section id="auto" title={t("What comes after")} icon="toEnd">
        <Row label={t("Moves by itself")} hint={t("A slideshow: every step stays for the seconds set here.")}>
          <Switch checked={g.auto !== null} label={t("Moves by itself")} onChange={(on) => set({ auto: on ? 6 : null })} />
        </Row>
        {g.auto !== null ? (
          <>
            <Row label={t("Seconds for each")}>
              <Seconds label={t("Seconds for each")} value={g.auto} min={0.5} max={3600} onChange={(auto) => set({ auto })} />
            </Row>
            <Row label={t("From the start again")} hint={t("Until a GO")}>
              <Switch checked={g.loop} label={t("From the start again")} onChange={(loop) => set({ loop })} />
            </Row>
          </>
        ) : null}
      </Section>
      {s ? (
        <Section id="enter" title={t("How they come in")} icon="crossfade" note={transitionText(t, s.transition ?? show.transition)}>
          <TransitionFields value={s.transition} fallback={show.transition} onChange={(transition, key) => edit((x) => ({ ...x, transition }), key)} />
        </Section>
      ) : null}
      <div className="vd-side__pad">
        <Button variant="sm" onClick={() => (useDoc.getState().change((d) => ungroup(d, g.id)), useUi.getState().select(g.steps[0] ? [g.steps[0].id] : []))}>
          {t("Undo the group, keep the steps")}
        </Button>
      </div>
    </>
  );
}

/* ---------------- the whole show ---------------- */

function ShowPanel({ show }: { show: Show }) {
  const t = useT();
  const change = useDoc.getState().change;
  const safety = useMedia((m) => (show.safety.thumb ? m.urls[`part:${show.safety.thumb}`] : undefined));
  const own = useMemo(() => selectedSteps(show, show.entries.map((e) => e.id)).filter((s) => s.transition), [show]);
  return (
    <>
      <div className="vd-side__name">
        <span className="vd-side__kind">
          <Icon name="curtain" size={15} />
        </span>
        <input className="ts-input" value={show.title} maxLength={200} placeholder={t("Title of the show")} aria-label={t("Title of the show")} onChange={(e) => change((d) => ({ ...d, title: e.target.value }), "title")} />
      </div>
      <Section id="s-tr" title={t("Transition of the show")} icon="crossfade">
        <TransitionFields value={show.transition} onChange={(v, key) => v && change((d) => ({ ...d, transition: v }), key && "show-tr")} />
        {own.length ? (
          <Button
            variant="sm"
            onClick={async () => {
              if (await confirmYesNo({ title: t("The same transition for every step"), message: t("{n} steps have a transition of their own: they will follow the one of the show.", { n: own.length }), cancel: t("Cancel"), confirm: t("Same for all"), close: t("Close") })) change((d) => patchSteps(d, own.map((s) => s.id), (s) => ({ ...s, transition: null })));
            }}
          >
            {t("Same for all the steps")}
          </Button>
        ) : (
          <p className="vd-hint">{t("Every step uses it, unless it has one of its own.")}</p>
        )}
      </Section>
      <Section id="s-safe" title={t("Safety image")} icon="image">
        <p className="vd-hint">{t("Covers everything with the T key when something goes wrong. Without an image the screen turns a plain dark colour.")}</p>
        <div className="vd-safety">
          <span className="vd-thumb vd-thumb--big">{safety ? <img src={safety} alt="" /> : <Icon name="image" size={18} />}</span>
          <div className="vd-btns vd-btns--col">
            <Button variant="sm" onClick={() => void chooseSafety(t)}>
              {show.safety.image ? t("Replace…") : t("Choose…")}
            </Button>
            {show.safety.image ? (
              <Button variant="sm" icon="trash" onClick={() => change((d) => ({ ...d, safety: { image: null, fade: d.safety.fade } }))}>
                {t("Remove")}
              </Button>
            ) : null}
          </div>
        </div>
        <Slide label={t("Fade")} value={show.safety.fade} min={0} max={10} step={0.1} def={1} unit=" s" onChange={(fade) => change((d) => ({ ...d, safety: { ...d.safety, fade } }), "safety-fade")} />
      </Section>
      <Section id="s-black" title={t("Black")} icon="blackout">
        <Slide label={t("Fade")} value={show.blackFade} min={0} max={10} step={0.1} def={2} unit=" s" onChange={(blackFade) => change((d) => ({ ...d, blackFade }), "black-fade")} />
      </Section>
      <Section id="s-col" title={t("Colours of all")} icon="sliders" open={false} note={isNeutral(show.color) ? "" : t("changed")}>
        <p className="vd-hint">{t("To suit the projector and the lights: images and videos without colours of their own follow these.")}</p>
        <ColorSliders value={show.color} onChange={(k, v) => change((d) => ({ ...d, color: { ...d.color, [k]: v } }), `color-all-${k}`)} />
      </Section>
    </>
  );
}

