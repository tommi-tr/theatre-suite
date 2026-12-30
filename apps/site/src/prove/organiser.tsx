import { render } from "preact";
import { useCallback, useEffect, useMemo, useReducer, useState } from "preact/hooks";
import { dayLabel, dayShort, inviteMessage, planDates, todayKey, type Board, type Lang } from "@theatre-suite/rehearsals";
import { LIMITS, type OrganiserView } from "../lib/prove/model";
import { pageUrl, tokenHere } from "./client";
import { forget, recall, remember, sidOf } from "./memory";
import { OrganiserStore } from "./organiser-store";
import { strings, type Strings } from "./strings";
import { Answers } from "./tab-answers";
import { Dates } from "./tab-dates";
import { Plan } from "./tab-plan";
import { Scenes } from "./tab-scenes";
import { Ask, Button, Care, Dialog, errorText, Field, Icon, LinkBox, Notice, Switch, TextBox, Toast, useRefresh, type ToastData } from "./ui";

/** What every tab of the organiser receives. */
export interface TabProps {
  t: Strings;
  lang: Lang;
  today: string;
  store: OrganiserStore;
  view: OrganiserView;
  /** The same data in the shape the plan rules want. */
  board: Board;
  toast: (d: ToastData) => void;
  goTo: (tab: Tab) => void;
  invite: () => void;
}

export type Tab = "dates" | "scenes" | "answers" | "plan";
const TABS: Tab[] = ["dates", "scenes", "answers", "plan"];

function Organiser({ lang, store }: { lang: Lang; store: OrganiserStore }) {
  const t = strings(lang);
  const today = todayKey();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [tab, setTab] = useState<Tab>("dates");
  const [open, setOpen] = useState<"" | "invite" | "settings">("");
  const [toast, setToast] = useState<(ToastData & { at: number }) | null>(null);
  const [gone, setGone] = useState(false);
  const sid = sidOf(store.token);
  const [kept, setKept] = useState(() => !!recall(sid, "organiser")?.kept);
  const view = store.view;

  useEffect(() => store.subscribe(() => redraw(0)), [store]);
  useEffect(() => void store.refresh(), [store]);
  useRefresh(() => void store.refresh(), 25);
  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (!store.dirty) return;
      void store.flush();
      e.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    return () => window.removeEventListener("beforeunload", leaving);
  }, [store]);
  useEffect(() => {
    if (view) remember({ sid, role: "organiser", token: store.token, title: view.doc.title, name: "", expires: view.expires });
  }, [view?.doc.title, view?.expires]);
  // The first time, open on the part that comes next.
  useEffect(() => {
    if (!view) return;
    document.title = `${view.doc.title} · ${lang === "it" ? "Prove" : "Rehearsals"}`;
    if (view.published) setTab("plan");
    else if (view.people.length) setTab("answers");
  }, [!view]);

  const board = useMemo<Board | null>(() => view && { ...view.doc, people: view.people }, [view]);
  const show = useCallback((d: ToastData) => setToast({ ...d, at: store.changes }), [store]);
  const home = `${lang === "en" ? "/en" : ""}/prove/`;

  if (gone) return <Notice title={t.sDeleted} text="" href={home} link={t.goHome} />;
  if (store.problem === "not_found" || store.problem === "not_allowed") {
    if (store.problem === "not_found") forget(sid, "organiser");
    return <Notice title={t.goneTitle} text={t.goneOrganiser} href={home} link={t.goHome} />;
  }
  if (store.problem === "inactive") return <Notice title={t.inactiveTitle} text={t.inactiveText} href={home} link={t.goHome} />;
  if (!view || !board) return <p class="wrap pv-loading">{store.problem ? errorText(t, store.problem) : t.loading}</p>;

  const { doc } = view;
  const answered = view.people.filter((p) => Object.keys(p.answers).length > 0).length;
  const counts: Record<Tab, string> = {
    dates: doc.dates.length ? String(doc.dates.length) : "",
    scenes: doc.scenes.length ? String(doc.scenes.length) : "",
    answers: view.people.length ? `${answered}/${view.people.length}` : "",
    plan: String(doc.dates.filter((d) => d.status === "confirmed").length || ""),
  };
  const goTo = (k: Tab) => {
    setTab(k);
    setToast(null);
  };
  const names: Record<Tab, string> = { dates: t.tabDates, scenes: t.tabScenes, answers: t.tabAnswers, plan: t.tabPlan };
  const props: TabProps = { t, lang, today, store, view, board, toast: show, goTo, invite: () => setOpen("invite") };
  const Content = { dates: Dates, scenes: Scenes, answers: Answers, plan: Plan }[tab];
  const move = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    goTo(next);
    document.getElementById(`tab-${next}`)?.focus();
  };

  return (
    <div class="wrap pv-page">
      <header class="pv-top">
        <div class="pv-top__text">
          <div class="eyebrow">{t.oEyebrow}</div>
          <h1>{doc.title}</h1>
          <p class="pv-top__meta">
            {t.by(doc.organiser)} · {doc.deadline ? t.untilDeadline(dayLabel(doc.deadline, lang)) : t.noDeadline}
          </p>
        </div>
        <div class="pv-top__side">
          <span class={`pv-save pv-save--${store.save}`} role="status">
            <Icon name={store.save === "saved" ? "yes" : store.save === "waiting" ? "warn" : "none"} size={15} weight={2.4} />
            {store.save === "saved" ? t.saved : store.save === "saving" ? t.saving : t.unsaved}
          </span>
          <Button icon="gear" onClick={() => setOpen("settings")}>
            {t.settings}
          </Button>
          <Button icon="share" look="dark" onClick={() => setOpen("invite")}>
            {t.invite}
          </Button>
        </div>
      </header>

      {store.problem && (
        <p class="callout callout--warn" role="alert">
          {errorText(t, store.problem)}
        </p>
      )}

      <Care t={t} lang={lang} />

      {!kept && (
        <section class="pv-keep" aria-labelledby="keep">
          <Icon name="key" size={26} />
          <div class="pv-keep__text">
            <h2 id="keep">{t.keepTitle}</h2>
            <p>{t.keepText}</p>
          </div>
          <div class="pv-keep__do">
            <LinkBox t={t} url={pageUrl("organizza", store.token, lang)} label={t.yourLink} />
            <Button
              small
              onClick={() => {
                remember({ sid, role: "organiser", token: store.token, title: doc.title, name: "", expires: view.expires, kept: true });
                setKept(true);
              }}
            >
              {t.keepDone}
            </Button>
          </div>
        </section>
      )}

      <div class="pv-tabs" role="tablist" aria-label={t.tabs} onKeyDown={move}>
        {TABS.map((k, i) => (
          <button key={k} id={`tab-${k}`} type="button" role="tab" aria-selected={k === tab} aria-controls="panel" tabIndex={k === tab ? 0 : -1} onClick={() => goTo(k)}>
            <span class="pv-tabs__n mono" aria-hidden="true">
              {i + 1}
            </span>
            {names[k]}
            {counts[k] && <span class="pv-tabs__c mono">{counts[k]}</span>}
          </button>
        ))}
      </div>
      <div id="panel" role="tabpanel" aria-labelledby={`tab-${tab}`} class="pv-panel">
        <Content {...props} />
      </div>

      {open === "invite" && <Invite {...props} onClose={() => setOpen("")} />}
      {open === "settings" && <Settings {...props} onClose={() => setOpen("")} onDeleted={() => (forget(sid, "organiser"), setGone(true))} />}
      <Toast t={t} toast={toast && (!toast.undo || toast.at === store.changes) ? toast : null} onClose={() => setToast(null)} />
    </div>
  );
}

function Invite({ t, lang, today, store, view, board, toast, onClose, goTo }: TabProps & { onClose: () => void }) {
  const { doc } = view;
  const [ask, setAsk] = useState(false);
  const link = pageUrl("rispondi", view.actorsToken, doc.lang);
  const dates = planDates(board, today).length;
  if (ask)
    return (
      <Ask
        t={t}
        title={t.iChange}
        text={t.iChangeAsk}
        yes={t.iChangeYes}
        onClose={() => setAsk(false)}
        onYes={async () => {
          try {
            await store.newLink({ actors: true });
            toast({ text: t.iChanged });
          } catch (e) {
            toast({ text: errorText(t, (e as Error).message) });
          }
          setAsk(false);
        }}
      />
    );
  return (
    <Dialog
      t={t}
      title={t.iTitle}
      onClose={onClose}
      footer={
        <>
          <a class="btn btn--plain btn--sm" href={link} target="_blank" rel="noopener noreferrer">
            {t.iPreview}
          </a>
          <Button look="plain" small onClick={() => setAsk(true)}>
            {t.iChange}
          </Button>
        </>
      }
    >
      {dates === 0 ? (
        <div class="callout callout--warn">
          <p>{t.iNoDates}</p>
          <p>
            <Button small icon="plus" onClick={() => (goTo("dates"), onClose())}>
              {t.dAddTitle}
            </Button>
          </p>
        </div>
      ) : (
        <>
          <p>{t.iText}</p>
          <TextBox t={t} label={t.iMessage} text={inviteMessage({ title: doc.title, organiser: doc.organiser, deadline: doc.deadline, link, dates }, doc.lang)} />
          <LinkBox t={t} url={link} label={t.iLinkOnly} look="line" />
        </>
      )}
    </Dialog>
  );
}

function Settings({ t, lang, today, store, view, onClose, onDeleted, toast }: TabProps & { onClose: () => void; onDeleted: () => void }) {
  const { doc } = view;
  const [title, setTitle] = useState(doc.title);
  const [organiser, setOrganiser] = useState(doc.organiser);
  const [note, setNote] = useState(doc.note);
  const [deadline, setDeadline] = useState(doc.deadline);
  const [showAnswers, setShow] = useState(doc.showAnswers);
  const [ask, setAsk] = useState(false);
  if (ask)
    return (
      <Ask
        t={t}
        title={t.sDelete}
        text={t.sDeleteAsk}
        yes={t.sDeleteYes}
        onClose={() => setAsk(false)}
        onYes={async () => {
          try {
            await store.deleteAll();
            onDeleted();
          } catch (e) {
            toast({ text: errorText(t, (e as Error).message) });
            setAsk(false);
          }
        }}
      />
    );
  const ok = title.trim() !== "" && organiser.trim() !== "";
  return (
    <Dialog
      t={t}
      title={t.sTitle}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button
            look="dark"
            disabled={!ok}
            onClick={() => {
              store.change((d) => ({ ...d, title: title.trim(), organiser: organiser.trim(), note, deadline, showAnswers }));
              onClose();
            }}
          >
            {t.save}
          </Button>
        </>
      }
    >
      <div class="pv-two">
        <Field label={t.cTitle}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.title} value={title} onInput={(e) => setTitle(e.currentTarget.value)} />}</Field>
        <Field label={t.cYou}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.organiser} value={organiser} onInput={(e) => setOrganiser(e.currentTarget.value)} />}</Field>
      </div>
      <Field label={`${t.cNote} (${t.optional})`}>{(id) => <textarea id={id} class="pv-input" rows={3} maxLength={LIMITS.note} value={note} onInput={(e) => setNote(e.currentTarget.value)} />}</Field>
      <Field label={`${t.sDeadline} (${t.optional})`} class="pv-field--short">
        {(id) => <input id={id} type="date" class="pv-input" min={today} value={deadline} onInput={(e) => setDeadline(e.currentTarget.value)} />}
      </Field>
      <Switch label={t.sShow} hint={t.sShowHint} checked={showAnswers} onChange={setShow} />
      <hr />
      <LinkBox t={t} url={pageUrl("organizza", store.token, lang)} label={t.yourLink} look="line" />
      <p class="pv-hint">{t.sExpires(dayShort(view.expires, lang))}</p>
      <p>
        <Button small look="danger" icon="trash" onClick={() => setAsk(true)}>
          {t.sDelete}
        </Button>
      </p>
    </Dialog>
  );
}

export function mount(el: HTMLElement, lang: Lang): void {
  window.addEventListener("hashchange", () => location.reload());
  el.replaceChildren();
  render(<Organiser lang={lang} store={new OrganiserStore(tokenHere())} />, el);
}
