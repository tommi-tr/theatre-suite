import { formatTime, useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { api } from "../lib/api";
import { pauseEverything, stopEverything } from "../lib/chime";
import { onAir } from "../lib/decks";
import { useAllSound } from "../state/allSound";
import { DECK_NAMES, useConsole, usePlayerDecks } from "../state/decks";
import { bringFromShow } from "../state/consoleActions";
import { useDoc } from "../state/doc";
import { useSettings } from "../state/settings";
import { useUi } from "../state/ui";

/** Stop all and Pause all, the same in every mode. */
export function StopPause({ row }: { row?: boolean }) {
  const t = useT();
  const { playing, pausedAll } = useAllSound();
  return (
    <div className={row ? "df-allbtns" : "df-gobar__left"}>
      <button
        type="button"
        className="df-stopall"
        onClick={() => stopEverything(false)}
        onDoubleClick={() => stopEverything(true)}
        onKeyDown={(e) => e.key === " " && e.preventDefault()}
        title={t("Fades out everything · twice: stops at once")}
      >
        <span className="df-stopall__label">
          <Icon name="stopAll" size={15} />
          <span className="df-bl">{t("Stop all")}</span>
        </span>
        <span className="df-kbd-stop">Esc</span>
      </button>
      <button
        type="button"
        className={pausedAll ? "df-pauseall df-pauseall--on" : "df-pauseall"}
        disabled={!playing && !pausedAll}
        onClick={pauseEverything}
        onKeyDown={(e) => e.key === " " && e.preventDefault()}
        aria-pressed={pausedAll}
        title={pausedAll ? t("Resume everything (P)") : t("Pause everything that plays (P)")}
      >
        <span className="df-stopall__label">
          <Icon name={pausedAll ? "playF" : "pauseF"} size={14} />
          <span className="df-bl">{pausedAll ? t("Resume all") : t("Pause all")}</span>
        </span>
        <span className="df-kbd-pause">P</span>
      </button>
    </div>
  );
}

/** One line saying what the other modes are still playing: changing mode never cuts a sound, nor hides it. */
export function OtherSound() {
  const t = useT();
  const mode = useUi((s) => s.mode);
  const live = useDoc((s) => s.live);
  const tracks = useDoc((s) => s.tracks);
  const desk = useConsole((s) => s.live);
  const slots = useConsole((s) => s.slots);
  const files = usePlayerDecks((s) => s.live);
  const names = usePlayerDecks((s) => s.slots);
  const fade = useSettings((s) => s.settings.fadeOutSec);
  const locked = useDoc((s) => s.locked);

  const show = mode === "show" ? [] : live.voices.filter((v, i, all) => all.findIndex((x) => x.trackId === v.trackId) === i);
  const decks = mode === "console" ? [] : desk.decks.flatMap((d, i) => ((onAir(d) || d.pausedByAll) && slots[i] ? [{ i, d, name: slots[i]!.name }] : []));
  const player = mode === "rehearsal" ? [] : files.decks.flatMap((d, i) => ((onAir(d) || d.pausedByAll) && names[i] ? [{ i, d, name: names[i]!.name }] : []));
  if (!show.length && !decks.length && !player.length) return null;
  const go = (m: "show" | "console" | "rehearsal") => useUi.getState().setMode(m);
  return (
    <div className="df-other" role="status">
      {show.length ? (
        <span className="df-other__group">
          <span className="ts-dot ts-dot--go" />
          <b>{t("In Show mode")}</b>
          {show.slice(0, 2).map((v) => (
            <span key={v.trackId} className="df-other__item">
              <span className="ts-ellipsis">{tracks.find((x) => x.id === v.trackId)?.file?.name ?? ""}</span>
              <span className="mono">{formatTime(v.positionSec)}</span>
              {mode === "console" && v.fading !== "out" ? (
                <Button variant="sm" icon="toEnd" disabled={locked} title={t("Goes on from the same point on a free deck, without a hole")} onClick={() => bringFromShow(t, v.trackId)}>
                  {t("Bring onto a deck")}
                </Button>
              ) : null}
              <Button variant="sm" icon="fadeOut" disabled={v.fading === "out"} onClick={() => api.engineStopTrack(v.trackId, fade).catch(() => {})}>
                {t("Fade out")}
              </Button>
            </span>
          ))}
          {show.length > 2 ? <span>{t("+{n} more", { n: show.length - 2 })}</span> : null}
          <Button variant="sm" icon="curtain" onClick={() => go("show")}>
            {t("Go to Show")}
          </Button>
        </span>
      ) : null}
      {decks.length ? (
        <span className="df-other__group">
          <span className="ts-dot ts-dot--go" />
          <b>{t("In the Console")}</b>
          {decks.slice(0, 2).map(({ i, d, name }) => (
            <span key={i} className="df-other__item">
              <span className="df-letter">{DECK_NAMES[i]}</span>
              <span className="ts-ellipsis">{name}</span>
              <span className="mono">{formatTime(d.pos)}</span>
              <Button variant="sm" icon="fadeOut" disabled={d.fade?.to === 0} onClick={() => useConsole.getState().send({ op: "fade", deck: i, to: 0, sec: fade, soft: true, bend: 0, then: "stop" })}>
                {t("Fade out")}
              </Button>
            </span>
          ))}
          {decks.length > 2 ? <span>{t("+{n} more", { n: decks.length - 2 })}</span> : null}
          <Button variant="sm" icon="sliders" onClick={() => go("console")}>
            {t("Go to the Console")}
          </Button>
        </span>
      ) : null}
      {player.length ? (
        <span className="df-other__group">
          <span className="ts-dot ts-dot--go" />
          <b>{t("In Rehearsal mode")}</b>
          <span className="df-other__item">
            <span className="ts-ellipsis">{player.map((p) => p.name).join(" · ")}</span>
            <Button variant="sm" icon="fadeOut" onClick={() => player.forEach((p) => usePlayerDecks.getState().send({ op: "fade", deck: p.i, to: 0, sec: fade, soft: true, bend: 0, then: "pause" }))}>
              {t("Fade out")}
            </Button>
          </span>
          <Button variant="sm" icon="headphones" onClick={() => go("rehearsal")}>
            {t("Go to Rehearsal")}
          </Button>
        </span>
      ) : null}
    </div>
  );
}
