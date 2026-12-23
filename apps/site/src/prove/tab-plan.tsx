import { useState } from "preact/hooks";
import {
  calledFor,
  capital,
  dayLabel,
  dayShort,
  durationLabel,
  fitOn,
  fitText,
  icsCalendar,
  itemsOn,
  minutesUsed,
  planDates,
  planEvents,
  planMessage,
  planProblems,
  problemText,
  progress,
  proposePlan,
  reasonFor,
  shortNames,
  sortDates,
  timeRange,
  type DateStatus,
  type PlanItem,
  type RehearsalDate,
} from "@theatre-suite/rehearsals";
import { hasUnpublished } from "../lib/prove/model";
import { pageUrl } from "./client";
import type { TabProps } from "./organiser";
import { DayBlock } from "./tab-dates";
import { Button, Dialog, download, Empty, errorText, fileName, Icon, IconButton, Switch, TextBox } from "./ui";

/** Tab 4: the scenes on the dates, the decisions, and what the actors receive. */
export function Plan(p: TabProps) {
  const { t, lang, today, store, view, board, toast, goTo } = p;
  const { doc } = view;
  const [drag, setDrag] = useState("");
  const [dialog, setDialog] = useState<"" | "publish" | "message">("");
  const dates = sortDates(doc.dates).filter((d) => d.day >= today);
  const hasScenes = doc.scenes.length > 0;
  const problems = planProblems(board, today);
  const draft = hasUnpublished(doc, view.people, view.published, today);
  const link = pageUrl("rispondi", view.actorsToken, doc.lang);
  const text = planMessage(board, { title: doc.title, link }, today, doc.lang);

  if (!dates.length)
    return (
      <Empty title={t.aNoDates} text={t.pEmptyText}>
        <Button look="dark" icon="plus" onClick={() => goTo("dates")}>
          {t.dAddTitle}
        </Button>
      </Empty>
    );

  const place = (sceneId: string, dateId: string) => {
    if (doc.plan.some((x) => x.sceneId === sceneId && x.dateId === dateId)) return;
    // A scene put there by hand is a decision: a new proposal does not move it.
    store.change((d) => (d.plan.some((x) => x.sceneId === sceneId && x.dateId === dateId) ? d : { ...d, plan: [...d.plan, { sceneId, dateId, locked: true }] }));
  };
  const propose = () => {
    const before = doc.plan;
    const people = view.people;
    store.change((d) => ({ ...d, plan: proposePlan({ ...d, people }, today) }));
    const n = proposePlan(board, today).filter((x) => dates.some((d) => d.id === x.dateId)).length;
    toast({ text: t.pProposed(n), undo: () => store.change((d) => ({ ...d, plan: before })) });
  };

  return (
    <>
      <div class={`pv-publish ${draft ? "is-draft" : view.published ? "is-live" : ""}`}>
        <Icon name={draft ? "warn" : view.published ? "yes" : "calendar"} size={20} />
        <p>{draft ? t.pDraft : view.published ? t.pPublished(when(view.published.at, lang)) : t.pNothingYet}</p>
        <div class="pv-row">
          {text && (
            <>
              <Button small icon="text" onClick={() => setDialog("message")}>
                {t.pMessage}
              </Button>
              <Button small icon="calendar" onClick={() => download(`${fileName(`${t.pPrintTitle} ${doc.title}`)}.ics`, icsCalendar(doc.title, planEvents(board, doc.title, lang)), "text/calendar;charset=utf-8")}>
                {t.pIcs}
              </Button>
            </>
          )}
          <Button small icon="print" onClick={() => window.print()}>
            {t.pPrint}
          </Button>
          <Button small look="dark" disabled={!draft && !doc.plan.length} onClick={() => setDialog("publish")}>
            {t.pPublish}
          </Button>
        </div>
      </div>

      <div class={hasScenes ? "pv-plan" : ""}>
        {hasScenes && (
          <aside class="pv-plan__side">
            <div class="pv-card">
              <Button look="dark" class="pv-wide" onClick={propose}>
                {doc.plan.length ? t.pProposeAgain : t.pPropose}
              </Button>
              <p class="pv-hint">{t.pProposeHint}</p>
              <Switch label={t.pMaybe} checked={doc.allowMaybe} onChange={(v) => store.change((d) => ({ ...d, allowMaybe: v }))} />
            </div>
            <div class="pv-card">
              <h2 class="pv-card__t">{t.pScenes}</h2>
              <p class="pv-hint pv-nodrag">{t.pDrag}</p>
              <ul class="pv-pool">
                {progress(board).map(({ scene, placed }) => (
                  <li
                    key={scene.id}
                    draggable
                    class={placed >= scene.times ? "is-done" : ""}
                    onDragStart={(e) => {
                      e.dataTransfer?.setData("text/plain", scene.name);
                      if (e.dataTransfer) e.dataTransfer.effectAllowed = "copy";
                      setDrag(scene.id);
                    }}
                    onDragEnd={() => setDrag("")}
                  >
                    <span class="pv-pool__grip">
                      <Icon name="grip" size={15} weight={2.6} />
                    </span>
                    <span class="pv-pool__n">{scene.name}</span>
                    <span class="mono">
                      {placed >= scene.times && <Icon name="yes" size={13} weight={3} />} {t.pPlaced(placed, scene.times)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div class="pv-card">
              <h2 class="pv-card__t">{t.pToFix}</h2>
              {problems.length ? (
                <ul class="pv-problems">
                  {problems.slice(0, 40).map((x, i) => (
                    <li key={i} class={x.kind === "absent" ? "is-stop" : ""}>
                      <Icon name="warn" size={15} />
                      <span>{problemText(x, board, lang)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p class="pv-hint">{t.pAllGood}</p>
              )}
            </div>
          </aside>
        )}
        <ul class="pv-plan__dates">
          {dates.map((d) => (
            <DateCard key={d.id} {...p} date={d} drag={drag} place={place} />
          ))}
        </ul>
      </div>
      <PrintSheet {...p} dates={dates} />
      {dialog === "publish" && <Publish {...p} dates={dates} onClose={() => setDialog("")} />}
      {dialog === "message" && (
        <Dialog t={t} title={t.pMessage} onClose={() => setDialog("")}>
          <TextBox t={t} label={t.iMessage} text={text} />
        </Dialog>
      )}
    </>
  );
}

function when(iso: string, lang: "it" | "en"): string {
  return new Date(iso).toLocaleString(lang === "it" ? "it-IT" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

const setStatus = (store: TabProps["store"], id: string, status: DateStatus) => store.change((d) => ({ ...d, dates: d.dates.map((x) => (x.id === id ? { ...x, status } : x)) }));

function DateCard({ t, lang, today, store, view, board, date: d, drag, place }: TabProps & { date: RehearsalDate; drag: string; place: (sceneId: string, dateId: string) => void }) {
  const [over, setOver] = useState(false);
  const items = itemsOn(board, d.id);
  const scenes = items.map((i) => board.scenes.find((s) => s.id === i.sceneId)).filter((s) => !!s);
  const names = shortNames(view.people);
  const call = calledFor(scenes, d.id, view.people);
  const used = minutesUsed(board, d.id);
  const off = d.status === "cancelled";
  const dragged = !off && drag ? board.scenes.find((s) => s.id === drag) : undefined;
  const canDrop = !!dragged && !items.some((i) => i.sceneId === drag);
  // While a scene is dragged, every date says at once whether its cast is complete.
  const look = dragged && canDrop ? fitOn(dragged, d.id, view.people).state : "";
  const left = board.scenes.filter((s) => !items.some((i) => i.sceneId === s.id)).map((s) => ({ s, fit: fitOn(s, d.id, view.people) }));

  const change = (item: PlanItem, f: (x: PlanItem) => PlanItem | null) =>
    store.change((doc) => ({ ...doc, plan: doc.plan.flatMap((x) => (x.dateId === item.dateId && x.sceneId === item.sceneId ? (f(x) ?? []) : x)) }));

  return (
    <li
      class={`pv-pdate is-${d.status} ${look ? `can-${look}` : ""} ${over && canDrop ? "is-over" : ""}`}
      onDragOver={(e) => {
        if (!canDrop) return;
        e.preventDefault();
        if (!over) setOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (canDrop) place(drag, d.id);
      }}
    >
      <DayBlock day={d.day} lang={lang} />
      <div class="pv-pdate__main">
        <div class="pv-pdate__head">
          <div>
            <span class="mono pv-pdate__time">{timeRange(d)}</span>
            {d.place && <span class="pv-pdate__place">{d.place}</span>}
            {d.status !== "open" && (
              <span class={`pv-badge pv-badge--${d.status}`}>
                <Icon name={off ? "no" : "yes"} size={12} weight={3} /> {t[d.status]}
              </span>
            )}
          </div>
          <div class="pv-row">
            {d.status === "open" && (
              <Button small icon="yes" onClick={() => setStatus(store, d.id, "confirmed")}>
                {t.pConfirm}
              </Button>
            )}
            {d.status === "confirmed" && (
              <Button small look="plain" onClick={() => setStatus(store, d.id, "open")}>
                {t.pUnconfirm}
              </Button>
            )}
            <Button small look="plain" onClick={() => setStatus(store, d.id, off ? "open" : "cancelled")}>
              {off ? t.pRestore : t.pCancelDate}
            </Button>
          </div>
        </div>
        {!off && board.scenes.length > 0 && (
          <>
            <ul class="pv-placed">
              {items.map((i) => {
                const s = board.scenes.find((x) => x.id === i.sceneId);
                const why = reasonFor(board, i, today);
                if (!s || !why) return null;
                const { fit } = why;
                return (
                  <li key={i.sceneId} class={`is-${fit.state}`}>
                    <Icon name={fit.state === "full" ? "yes" : fit.state === "maybe" ? "maybe" : "warn"} size={16} weight={2.6} />
                    <span class="pv-placed__t">
                      <b>{s.name}</b>
                      <span>
                        {capital(fit.state === "full" ? t.pFull : fitText(fit, board, lang))}
                        {why.onlyDate && `, ${t.pOnly}`} · {durationLabel(s.minutes)}
                      </span>
                    </span>
                    <IconButton
                      icon={i.locked ? "lock" : "unlock"}
                      class={i.locked ? "is-on" : ""}
                      aria-pressed={i.locked}
                      label={`${i.locked ? t.pUnlock : t.pLock}: ${s.name}`}
                      onClick={() => change(i, (x) => ({ ...x, locked: !x.locked }))}
                    />
                    <IconButton icon="no" label={`${t.pTakeOff}: ${s.name}`} onClick={() => change(i, () => null)} />
                  </li>
                );
              })}
            </ul>
            <div class="pv-pdate__foot">
              {left.length > 0 && (
                <select
                  class="pv-assign"
                  aria-label={`${t.pAddScene}, ${dayLabel(d.day, lang)}`}
                  value=""
                  onChange={(e) => {
                    const id = e.currentTarget.value;
                    e.currentTarget.value = "";
                    if (id) place(id, d.id);
                  }}
                >
                  <option value="">+ {t.pAddScene}</option>
                  {(["full", "maybe", "no"] as const).map((state) => {
                    const list = left.filter((x) => x.fit.state === state);
                    return (
                      list.length > 0 && (
                        <optgroup key={state} label={{ full: t.aCan, maybe: t.aCanMaybe, no: t.aCannot }[state]}>
                          {list.map(({ s, fit }) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                              {state !== "full" ? ` (${fitText(fit, board, lang)})` : ""}
                            </option>
                          ))}
                        </optgroup>
                      )
                    );
                  })}
                </select>
              )}
              {items.length > 0 && (
                <span class={`pv-time ${used > d.minutes ? "is-over" : ""}`}>
                  <span class="pv-time__bar" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (used / d.minutes) * 100)}%` }} />
                  </span>
                  {t.pUsed(durationLabel(used), durationLabel(d.minutes))}
                </span>
              )}
            </div>
            {(call.needed.length > 0 || call.welcome.length > 0) && (
              <p class="pv-called">
                {t.pCalled}: {call.needed.map((id) => names.get(id)).join(", ") || "–"}
                {call.welcome.length > 0 && ` (${t.pWelcome}: ${call.welcome.map((id) => names.get(id)).join(", ")})`}
              </p>
            )}
          </>
        )}
      </div>
    </li>
  );
}

/** Which rehearsals become official, then the message for the group. */
function Publish({ t, lang, today, store, view, board, toast, dates, onClose }: TabProps & { dates: RehearsalDate[]; onClose: () => void }) {
  const [on, setOn] = useState(() => new Set(planDates(board, today).filter((d) => d.status === "confirmed" || itemsOn(board, d.id).length > 0).map((d) => d.id)));
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { doc } = view;
  if (done)
    return (
      <Dialog
        t={t}
        title={t.pPublishedNow}
        onClose={onClose}
        footer={
          <Button look="dark" onClick={onClose}>
            {t.done}
          </Button>
        }
      >
        <p>{t.pPublishedText}</p>
        <TextBox t={t} label={t.iMessage} text={planMessage(board, { title: doc.title, link: pageUrl("rispondi", view.actorsToken, doc.lang) }, today, doc.lang)} />
      </Dialog>
    );
  const open = dates.filter((d) => d.status !== "cancelled");
  const off = dates.filter((d) => d.status === "cancelled");
  const nothing = on.size === 0 && off.length === 0 && !view.published;
  const go = async () => {
    setBusy(true);
    store.change((x) => ({ ...x, dates: x.dates.map((d) => (d.day < today || d.status === "cancelled" ? d : { ...d, status: on.has(d.id) ? "confirmed" : "open" })) }));
    const ok = await store.flush(true);
    setBusy(false);
    if (ok) setDone(true);
    else toast({ text: errorText(t, store.problem) });
  };
  return (
    <Dialog
      t={t}
      title={t.pPublishTitle}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button look="dark" disabled={busy || nothing} onClick={() => void go()}>
            {t.pPublish}
          </Button>
        </>
      }
    >
      <p>{nothing ? t.pPublishNone : t.pPublishText}</p>
      <ul class="pv-checks">
        {open.map((d) => (
          <li key={d.id}>
            <label>
              <input type="checkbox" checked={on.has(d.id)} onChange={() => setOn((s) => (s.has(d.id) ? new Set([...s].filter((x) => x !== d.id)) : new Set([...s, d.id])))} />
              <span>
                <b>{capital(dayLabel(d.day, lang))}</b>, <span class="mono">{d.time}</span>
                <span class="pv-hint">
                  {itemsOn(board, d.id)
                    .map((i) => board.scenes.find((s) => s.id === i.sceneId)?.name)
                    .join("; ") || (board.scenes.length ? t.pNothing : d.place)}
                </span>
              </span>
            </label>
          </li>
        ))}
        {off.map((d) => (
          <li key={d.id} class="is-cancelled">
            <Icon name="no" size={16} />
            <span>
              <b>{capital(dayLabel(d.day, lang))}</b>, <span class="mono">{d.time}</span>
              <span class="pv-badge pv-badge--cancelled">{t.cancelled}</span>
            </span>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}

/** Only on paper: a plain table, one row for every confirmed date (or for every date, if none is). */
function PrintSheet({ t, lang, view, board, dates }: TabProps & { dates: RehearsalDate[] }) {
  const names = shortNames(view.people);
  const confirmed = dates.filter((d) => d.status === "confirmed");
  const list = confirmed.length ? confirmed : dates.filter((d) => d.status !== "cancelled");
  return (
    <div class="pv-print" aria-hidden="true">
      <h1>{view.doc.title}</h1>
      <p>
        {t.pPrintTitle}. {t.pPrintAt(when(new Date().toISOString(), lang))}
      </p>
      <table>
        <thead>
          <tr>
            <th>{t.when}</th>
            <th>{t.where}</th>
            {board.scenes.length > 0 && <th>{t.what}</th>}
            {board.scenes.length > 0 && <th>{t.who}</th>}
          </tr>
        </thead>
        <tbody>
          {list.map((d) => {
            const scenes = itemsOn(board, d.id).flatMap((i) => board.scenes.find((s) => s.id === i.sceneId) ?? []);
            const call = calledFor(scenes, d.id, view.people);
            return (
              <tr key={d.id}>
                <td>
                  <b>{capital(dayShort(d.day, lang))}</b>
                  <br />
                  {timeRange(d)}
                </td>
                <td>{[d.place, d.note].filter(Boolean).join(" · ")}</td>
                {board.scenes.length > 0 && <td>{scenes.map((s) => s.name).join("; ")}</td>}
                {board.scenes.length > 0 && <td>{call.needed.map((id) => names.get(id)).join(", ")}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
