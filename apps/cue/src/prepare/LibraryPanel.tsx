import type { ReactNode } from "react";
import { KIND_ICON } from "@theatre-suite/projection";
import { useT } from "@theatre-suite/core";
import { Button, Icon } from "@theatre-suite/ui";
import { anchorAtPoint, scriptLive } from "../script/view";
import { useScriptDoc } from "../script/store";
import type { VideoDo } from "../model/gos";
import { usable, type AudioItem, type LightItem, type LoadedSource, type SourceApp, type VideoItem } from "../model/sources";
import { useThumb } from "../lib/media";
import { DO_ICON, doName, kindName, stepTitle } from "../lib/steps";
import { useLibrary } from "../store/library";
import { addItemAt, newGoHere } from "./actions";
import { endItemDrag, startItemDrag, type DragPayload } from "./drag";
import { fmtDuration } from "./format";
import { useLibraryUi, type LibTab } from "./libraryUi";
import { MiniThumb } from "./MiniThumb";
import { SourcesArea } from "./SourcesArea";
import "./prepare.css";

const TABS: { id: LibTab; label: string; app: SourceApp }[] = [
  { id: "lights", label: "Lights", app: "granvelo" },
  { id: "audio", label: "Audio", app: "diaframma" },
  { id: "video", label: "Video", app: "video" },
];

/** "Nuovo GO qui" (N): the selected library item, or an empty GO, at the reading point of the script. */
export async function placeHere(): Promise<boolean> {
  const c = scriptLive.centre();
  const anchor = c ? await anchorAtPoint(c.x, c.y) : null;
  if (!anchor) return false;
  const item = useLibraryUi.getState().selected;
  if (item) addItemAt(anchor, item);
  else newGoHere(anchor);
  return true;
}

const matches = (q: string, ...fields: (string | number | null)[]) => !q || fields.some((f) => f !== null && String(f).toLowerCase().includes(q));

/** The libraries on the left of Prepara: linked files, then Luci · Audio · Video with search; items drag onto the script. */
export function LibraryPanel() {
  const t = useT();
  const tab = useLibraryUi((s) => s.tab);
  const query = useLibraryUi((s) => s.query);
  const selected = useLibraryUi((s) => s.selected);
  const library = useLibrary((s) => s.library);
  const scriptReady = useScriptDoc((s) => s.status === "ready");
  const q = query.trim().toLowerCase();

  const app = TABS.find((x) => x.id === tab)!.app;
  const linked = library.sources.filter((s) => s.link.app === app);
  const groups = linked.filter(usable);

  return (
    <aside className="cue-library cue-lib" aria-label={t("Libraries")}>
      <SourcesArea />
      <div className="cue-lib__tabs" role="tablist" aria-label={t("Libraries")}>
        {TABS.map((x) => (
          <button
            key={x.id}
            type="button"
            role="tab"
            aria-selected={tab === x.id}
            className={`cue-lib__tab cue-lib__tab--${x.id}`}
            onClick={() => useLibraryUi.getState().setTab(x.id)}
          >
            {t(x.label)}
          </button>
        ))}
      </div>
      <label className="cue-lib__search">
        <Icon name="search" size={13} />
        <input
          className="cue-lib__input"
          type="search"
          value={query}
          placeholder={t("Search…")}
          aria-label={t("Search in the library")}
          onChange={(e) => useLibraryUi.getState().setQuery(e.currentTarget.value)}
          onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), useLibraryUi.getState().setQuery(""))}
        />
      </label>
      <div className="cue-lib__scroll" role="tabpanel">
        {!linked.length ? (
          <p className="cue-lib__note">
            {tab === "lights"
              ? t("Link a Granvelo file to see its light memories here.")
              : tab === "audio"
                ? t("Link a Diaframma file to see its sound tracks here.")
                : t("Link a Video file to see its images, videos and slides here. Cue projects them by itself.")}
          </p>
        ) : groups.length === 0 ? (
          <p className="cue-lib__note">{t("The linked file cannot be used now: see Linked files above.")}</p>
        ) : (
          groups.map((s) => {
            const Group = tab === "lights" ? LightGroup : tab === "audio" ? AudioGroup : VideoGroup;
            return <Group key={s.link.id} source={s} q={q} selected={selected} />;
          })
        )}
      </div>
      <div className="cue-lib__foot">
        <p className="cue-library__hint">{t("Drag onto the script to create a GO")}</p>
        <Button
          variant="sm"
          kbd="N"
          disabled={!scriptReady}
          title={selected ? t("The selected item at the reading point of the script") : t("An empty GO at the reading point of the script")}
          onClick={() => void placeHere()}
        >
          {t("New GO here")}
        </Button>
      </div>
    </aside>
  );
}

const same = (a: DragPayload | null, b: DragPayload) => !!a && a.kind === b.kind && a.sourceId === b.sourceId && a.itemId === b.itemId;

function GroupHead({ source, count }: { source: LoadedSource; count: number }) {
  const t = useT();
  return (
    <div className="cue-lib__group">
      <span className="ts-ellipsis" title={source.link.path}>
        {source.title}
      </span>
      {source.status.state === "otherDocument" ? <Icon name="alert" size={12} /> : null}
      <span className="cue-lib__groupn" aria-label={t("{n} items", { n: count })}>
        {count}
      </span>
    </div>
  );
}

function LightGroup({ source, q, selected }: { source: LoadedSource; q: string; selected: DragPayload | null }) {
  const t = useT();
  const items = source.lights.filter((l) => matches(q, l.name, l.number, l.note));
  return (
    <section>
      <GroupHead source={source} count={items.length} />
      {items.length === 0 ? <p className="cue-lib__note">{q ? t("Nothing found.") : t("No memories in this file.")}</p> : items.map((l) => <LightRow key={l.id} item={l} selected={selected} />)}
    </section>
  );
}

/** One item of the library: dragged onto the script, or chosen with a click for "New GO here". */
function Row({ payload, selected, dept, title, children }: { payload: DragPayload; selected: DragPayload | null; dept: LibTab; title?: string; children: ReactNode }) {
  const on = same(selected, payload);
  const toggle = () => useLibraryUi.getState().select(on ? null : payload);
  return (
    <div
      className={`cue-item cue-item--${dept}${on ? " cue-item--on" : ""}`}
      draggable
      role="option"
      aria-selected={on}
      tabIndex={0}
      title={title}
      onDragStart={(e) => startItemDrag(e, payload)}
      onDragEnd={endItemDrag}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        toggle();
      }}
    >
      {children}
    </div>
  );
}

function LightRow({ item, selected }: { item: LightItem; selected: DragPayload | null }) {
  const t = useT();
  return (
    <Row payload={{ kind: "light", ...item.key }} selected={selected} dept="lights" title={item.note || undefined}>
      <span className="cue-item__num">{item.number}</span>
      <MiniThumb thumb={item.thumbnail} />
      <span className="cue-item__body">
        <span className="cue-item__name ts-ellipsis">{item.name || t("(no name)")}</span>
        {item.note ? <span className="cue-item__sub ts-ellipsis">{item.note}</span> : null}
      </span>
      {item.startsByItself ? (
        <span className="cue-item__auto" title={t("Starts by itself after the memory before it")}>
          <Icon name="nextF" size={11} />
        </span>
      ) : null}
    </Row>
  );
}

function AudioGroup({ source, q, selected }: { source: LoadedSource; q: string; selected: DragPayload | null }) {
  const t = useT();
  const items = source.audio.filter((a) => !a.hidden && a.hasFile && matches(q, a.name, a.number));
  return (
    <section>
      <GroupHead source={source} count={items.length} />
      {items.length === 0 ? <p className="cue-lib__note">{q ? t("Nothing found.") : t("No tracks in this file.")}</p> : items.map((a) => <AudioRow key={a.id} item={a} selected={selected} />)}
    </section>
  );
}

function AudioRow({ item, selected }: { item: AudioItem; selected: DragPayload | null }) {
  const t = useT();
  return (
    <Row payload={{ kind: "audio", ...item.key }} selected={selected} dept="audio">
      <span className="cue-item__num">{item.number ?? ""}</span>
      <span className="cue-item__body">
        <span className="cue-item__name ts-ellipsis">{item.name}</span>
        <span className="cue-item__sub">
          {fmtDuration(item.durationSec)}
          {item.loop ? ` · ${t("loop")}` : ""}
          {item.path === null ? <span className="cue-item__warn"> · {t("audio file not found")}</span> : null}
        </span>
      </span>
      {item.startsByItself ? (
        <span className="cue-item__auto" title={item.start === "crossfadeFromPrevious" ? t("Starts by itself, crossfading with the track before") : t("Starts by itself when the track before ends")}>
          <Icon name="nextF" size={11} />
        </span>
      ) : null}
    </Row>
  );
}

const DOS: VideoDo[] = ["next", "previous", "clear"];

/** The Video tab: the commands to the screens, then the steps of the file in their order, slides under their presentation. */
function VideoGroup({ source, q, selected }: { source: LoadedSource; q: string; selected: DragPayload | null }) {
  const t = useT();
  const items = source.videos.map((item, i) => ({ item, n: i + 1 })).filter(({ item, n }) => matches(q, item.name, n, item.notes, item.group?.name ?? null));
  const hints: Record<VideoDo, string> = {
    next: t("What follows in the order of the file, or the next click of a live PowerPoint"),
    previous: t("What came before in the order of the file"),
    clear: t("Nothing on the screens: black until the next picture"),
  };
  return (
    <section>
      {q
        ? null
        : DOS.map((d) => (
            <Row key={d} payload={{ kind: "videoDo", sourceId: "", itemId: d }} selected={selected} dept="video" title={hints[d]}>
              <span className="cue-vthumb cue-vthumb--step">
                <Icon name={DO_ICON[d]} size={11} />
              </span>
              <span className="cue-item__body">
                <span className="cue-item__name ts-ellipsis">{doName(t, d)}</span>
              </span>
            </Row>
          ))}
      <GroupHead source={source} count={items.length} />
      {items.length === 0 ? <p className="cue-lib__note">{q ? t("Nothing found.") : t("No steps in this file yet: add them in Video.")}</p> : null}
      {items.map(({ item, n }, i) => (
        <div key={item.id}>
          {item.group && item.group.id !== items[i - 1]?.item.group?.id ? <p className="cue-lib__sub ts-ellipsis">{item.group.name}</p> : null}
          <Row payload={{ kind: "video", ...item.key }} selected={selected} dept="video" title={item.notes || undefined}>
            <span className="cue-item__num">{n}</span>
            <StepThumb item={item} className="cue-vthumb" />
            <span className="cue-item__body">
              <span className="cue-item__name ts-ellipsis">{stepTitle(t, item)}</span>
              <span className="cue-item__sub ts-ellipsis">
                {kindName(t, item.kind)}
                {item.duration ? ` · ${fmtDuration(item.duration)}` : ""}
                {item.skip ? ` · ${t("skipped in Video")}` : ""}
              </span>
            </span>
          </Row>
        </div>
      ))}
    </section>
  );
}

/** The picture of a step (a frame of a video), or the icon of its kind. */
export function StepThumb({ item, className }: { item: Pick<VideoItem, "thumb" | "kind"> | null; className: string }) {
  const url = useThumb(item?.thumb);
  return (
    <span className={className} style={url ? { backgroundImage: `url("${url}")` } : undefined} aria-hidden="true">
      {url ? null : <Icon name={item ? KIND_ICON[item.kind] : "image"} size={13} />}
    </span>
  );
}
