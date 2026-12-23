import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { formatTime } from "@theatre-suite/core";
import { colorFilter, temperatureGains } from "../color";
import { cropBox } from "../geometry";
import { videoClock, videoEnvelope } from "../stack";
import type { DrawItem } from "../state";
import type { TextStyle } from "../types";

const FILL: CSSProperties = { position: "absolute", inset: 0 };

export interface ItemProps {
  item: DrawItem;
  /** On screen (false: loaded in advance, hidden). */
  live: boolean;
  at: number;
  paused: number | null;
  /** 0–1; 0 = silent. */
  volume: number;
  /** Another picture is taking its place: the sound goes away with the image. */
  leaving: { at: number; duration: number } | null;
  /** It can be shown without a hole. */
  onReady: () => void;
  onError: () => void;
}

/** One picture of a layer: image, video, colour, text, countdown, camera. */
export function Item(p: ItemProps) {
  const { item } = p;
  const id = useId().replace(/[^A-Za-z0-9]/g, "");
  const filter = colorFilter(item.color, `t${id}`);
  const gains = temperatureGains(item.color.temperature);
  const { look } = item;
  const moved: CSSProperties = {
    ...FILL,
    opacity: look.opacity,
    filter,
    transform: `translate(${look.x * 100}%, ${look.y * 100}%) rotate(${look.rotation}deg) scale(${look.scale * (look.flipH ? -1 : 1)}, ${look.scale * (look.flipV ? -1 : 1)})`,
  };
  return (
    <div style={moved}>
      {item.color.temperature !== 0 ? (
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
          <filter id={`t${id}`} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={`${gains.r} 0 0 0 0  0 1 0 0 0  0 0 ${gains.b} 0 0  0 0 0 1 0`} />
          </filter>
        </svg>
      ) : null}
      <Content {...p} />
    </div>
  );
}

function Content(p: ItemProps) {
  const { item, onReady } = p;
  const isMedia = item.kind === "image" || item.kind === "video" || item.kind === "camera";
  const missing = (item.kind === "image" || item.kind === "video") && !item.url;
  useEffect(() => {
    if (!isMedia || missing) onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMedia, missing]);
  if (missing) return null;
  switch (item.kind) {
    case "image":
      return (
        <Framed item={item}>
          {(style) => <img src={item.url!} alt="" draggable={false} decoding="sync" style={style} onLoad={onReady} onError={() => (p.onError(), onReady())} />}
        </Framed>
      );
    case "video":
      return <Video {...p} />;
    case "camera":
      return <Camera {...p} />;
    case "color": {
      const [a, b] = item.fill?.colors ?? ["#000000"];
      return <div style={{ ...FILL, background: b ? `linear-gradient(${item.fill!.angle}deg, ${a}, ${b})` : a }} />;
    }
    case "text":
      return item.text ? <TextBlock text={item.text.text} style={item.text.style} /> : null;
    case "timer":
      return <Timer {...p} />;
    default:
      return null;
  }
}

/** The image in its frame: the crop decides the proportions, the fit how they enter the picture. */
function Framed({ item, children }: { item: DrawItem; children: (style: CSSProperties) => React.ReactNode }) {
  const { fit } = item.look;
  const known = item.width > 0 && item.height > 0;
  const box = cropBox(item.look, item.width, item.height);
  if (!known) return <>{children({ ...FILL, width: "100%", height: "100%", objectFit: fit === "stretch" ? "fill" : fit === "fill" ? "cover" : "contain" })}</>;
  const size: CSSProperties =
    fit === "stretch"
      ? { width: "100%", height: "100%" }
      : { width: `${fit === "fill" ? "max" : "min"}(100cqw, ${(box.aspect * 100).toFixed(4)}cqh)`, aspectRatio: String(box.aspect) };
  return (
    <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", overflow: "hidden", ...size }}>
      {children({ position: "absolute", left: `${box.left * 100}%`, top: `${box.top * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%`, maxWidth: "none", objectFit: "fill", display: "block" })}
    </div>
  );
}

/** A muted copy further than this from the clock jumps; closer than that it only runs a little faster or slower. */
const JUMP_S = 0.35;
/** The copy with the sound is left alone (a jump is heard) unless it is really lost. */
const JUMP_AUDIO_S = 1.5;

function Video({ item, live, at, paused, volume, leaving, onReady, onError }: ItemProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const play = item.play!;
  const [picture, setPicture] = useState(1);
  const still = paused !== null;
  const leaveAt = leaving?.at;

  // Loaded in advance: stands on its first frame.
  useEffect(() => {
    const v = ref.current;
    if (!v || live) return;
    const cue = () => {
      if (Math.abs(v.currentTime - play.in) > 0.05) v.currentTime = play.in;
    };
    if (v.readyState >= 1) cue();
    else v.addEventListener("loadedmetadata", cue, { once: true });
    return () => v.removeEventListener("loadedmetadata", cue);
  }, [live, play.in]);

  useEffect(() => {
    const v = ref.current;
    if (!v || !live) return;
    let raf = 0;
    const step = () => {
      raf = requestAnimationFrame(step);
      if (v.readyState < 1) return;
      const elapsed = ((paused ?? Date.now()) - at) / 1000;
      const c = videoClock(play, v.duration || 0, elapsed);
      const env = videoEnvelope(play, elapsed, c.left);
      setPicture((old) => (Math.abs(old - env.picture) > 0.004 || env.picture === 0 || env.picture === 1 ? env.picture : old));
      const out = leaving ? (leaving.duration > 0 ? Math.max(0, 1 - (Date.now() - leaving.at) / 1000 / leaving.duration) : 0) : 1;
      const sound = volume * play.volume * env.sound * out;
      v.muted = sound <= 0;
      if (sound > 0) v.volume = Math.min(1, sound);
      const drift = v.currentTime - c.position;
      if (still || c.over) {
        if (!v.paused) v.pause();
        // Stop on the last frame, not past it.
        const stop = c.over && Number.isFinite(v.duration) ? Math.min(c.position, v.duration - 0.04) : c.position;
        if (Math.abs(v.currentTime - stop) > 0.12 && !v.seeking) v.currentTime = stop;
        return;
      }
      let rate = play.speed;
      if (play.end === "loop") {
        // A loop keeps its own time: following the clock would be seen at every turn.
        const end = play.out ?? Infinity;
        if (!v.seeking && (v.currentTime >= end - 0.02 || v.currentTime < play.in - 0.2 || (play.in > 0 && v.ended))) v.currentTime = play.in;
      } else {
        // At the start it plays from its first frame even if it took a moment to load.
        const limit = elapsed < 2 ? 2 : volume > 0 ? JUMP_AUDIO_S : JUMP_S;
        if (Math.abs(drift) > limit && !v.seeking) v.currentTime = c.position;
        if (volume <= 0 && Math.abs(drift) >= 0.04) rate *= drift > 0 ? 0.95 : 1.05;
      }
      if (Math.abs(v.playbackRate - rate) > 0.001) v.playbackRate = rate;
      if (v.paused) void v.play().catch(() => {});
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [live, at, paused, still, volume, play, leaveAt]);

  const whole = play.end === "loop" && play.in === 0 && play.out === null;
  return (
    <div style={{ ...FILL, opacity: picture }}>
      <Framed item={item}>
        {(style) => (
          <video
            ref={ref}
            src={item.url!}
            style={style}
            preload="auto"
            playsInline
            disableRemotePlayback
            muted
            loop={whole}
            onLoadedData={onReady}
            onError={() => (onError(), onReady())}
          />
        )}
      </Framed>
    </div>
  );
}

/** Screens of the same camera in one page share the stream. */
function Camera({ item, onReady, onError }: ItemProps) {
  const ref = useRef<HTMLVideoElement>(null);
  const { deviceId, label } = item.camera ?? { deviceId: "", label: "" };
  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    void (async () => {
      try {
        const all = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
        // The id changes from one computer to another: the name finds the same camera again.
        const found = all.find((d) => d.deviceId && d.deviceId === deviceId) ?? all.find((d) => label && d.label === label);
        const size = { width: { ideal: 1920 }, height: { ideal: 1080 } };
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: found ? { deviceId: { exact: found.deviceId }, ...size } : size });
        if (gone) return stream.getTracks().forEach((t) => t.stop());
        if (ref.current) {
          ref.current.srcObject = stream;
          await ref.current.play().catch(() => {});
        }
      } catch {
        if (!gone) onError();
      }
      if (!gone) onReady();
    })();
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deviceId, label]);
  const { fit } = item.look;
  return <video ref={ref} muted playsInline style={{ ...FILL, width: "100%", height: "100%", objectFit: fit === "stretch" ? "fill" : fit === "fill" ? "cover" : "contain" }} />;
}

export const FONTS: Record<string, string> = {
  sans: '"Geist Sans", "Segoe UI", "Helvetica Neue", Arial, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  mono: '"Geist Mono", Consolas, Menlo, monospace',
};

export function TextBlock({ text, style: s }: { text: string; style: TextStyle }) {
  return (
    <div
      style={{
        ...FILL,
        padding: `${s.margin}cqh ${Math.max(s.margin, 4)}cqh`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: s.position === "top" ? "flex-start" : s.position === "bottom" ? "flex-end" : "center",
        alignItems: s.align === "left" ? "flex-start" : s.align === "right" ? "flex-end" : "center",
      }}
    >
      <div
        style={{
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          textAlign: s.align,
          color: s.color,
          fontFamily: FONTS[s.font] ?? `${JSON.stringify(s.font)}, ${FONTS.sans}`,
          fontSize: `${s.size}cqh`,
          fontWeight: s.weight,
          fontStyle: s.italic ? "italic" : "normal",
          lineHeight: 1.22,
          fontVariantNumeric: "tabular-nums",
          textShadow: s.shadow ? `0 0 ${s.size * 0.12}cqh rgba(0,0,0,.85), 0 ${s.size * 0.04}cqh ${s.size * 0.08}cqh rgba(0,0,0,.7)` : undefined,
          ...(s.box > 0 && { background: `rgba(0,0,0,${s.box})`, padding: `${s.size * 0.18}cqh ${s.size * 0.4}cqh`, borderRadius: `${s.size * 0.12}cqh` }),
        }}
      >
        {text}
      </div>
    </div>
  );
}

/** Text of a countdown (rounded up: 0:00 is the end), of a stopwatch or of the clock. */
export function timerText(mode: "down" | "up" | "clock", seconds: number, elapsed: number, date: Date): string {
  if (mode === "clock") return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  return formatTime(mode === "up" ? Math.max(0, elapsed) : Math.ceil(Math.max(0, seconds - elapsed)));
}

function Timer({ item, at, paused, live }: ItemProps) {
  const timer = item.timer!;
  const read = () => timerText(timer.mode, timer.seconds, live ? ((paused ?? Date.now()) - at) / 1000 : 0, new Date());
  const [text, setText] = useState(read);
  useLayoutEffect(() => {
    setText(read());
    const id = setInterval(() => setText(read()), 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timer.mode, timer.seconds, at, paused, live]);
  return <TextBlock text={text} style={timer.style} />;
}
