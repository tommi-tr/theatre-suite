import { render } from "preact";
import { useEffect, useReducer, useState } from "preact/hooks";
import { calendarEvent, capital, dayLabel, googleCalendarUrl, icsCalendar, joinNames, monthLabel, timeRange, todayKey, type Answer, type Lang } from "@theatre-suite/rehearsals";
import { LIMITS, type ActorDate, type ActorView } from "../lib/prove/model";
import { ActorStore } from "./actor-store";
import { pageUrl, tokenHere, type ApiProblem } from "./client";
import { forget, recall, remember, sidOf } from "./memory";
import { strings, type Strings } from "./strings";
import { DayBlock } from "./tab-dates";
import { Ask, Button, Care, Dialog, download, errorText, Field, fileName, Icon, LinkBox, Mark, Notice, Toast, useRefresh, type ToastData } from "./ui";

interface Props {
  t: Strings;
  lang: Lang;
  today: string;
  store: ActorStore;
  view: ActorView;
}

/**
 * The page of an actor, made for the phone. With the link of the group it asks for a name; from then
 * on this device keeps the personal link and goes straight to the answers.
 */
function Actor({ lang, link }: { lang: Lang; link: string }) {
  const t = strings(lang);
  const today = todayKey();
  const [store, setStore] = useState(() => new ActorStore((link.startsWith("a") && recall(sidOf(link), "actor")?.token) || link));
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [toast, setToast] = useState<ToastData | null>(null);
  const [left, setLeft] = useState(false);
  const { view, problem } = store;
  const sid = sidOf(link);

  useEffect(() => store.subscribe(() => redraw(0)), [store]);
  useEffect(() => void store.refresh(), [store]);
  useRefresh(() => void store.refresh(), 60);
  useEffect(() => {
    // Closing the page right after a tap: what is waiting leaves now.
    const leaving = () => document.visibilityState === "hidden" && void store.flush(true);
    document.addEventListener("visibilitychange", leaving);
    window.addEventListener("pagehide", leaving);
    return () => {
      document.removeEventListener("visibilitychange", leaving);
      window.removeEventListener("pagehide", leaving);
    };
  }, [store]);
  useEffect(() => {
    if (!view) return;
    document.title = `${view.title} · ${lang === "it" ? "Prove" : "Rehearsals"}`;
    if (view.me) remember({ sid, role: "actor", token: store.token, title: view.title, name: view.me.name, expires: view.expires });
  }, [view?.me?.name, view?.title, view?.expires, store.token]);

  // The personal link kept here was replaced or the person removed: start again from the group link.
  const stale = problem === "not_found" && link.startsWith("a") && store.token !== link && !left;
  useEffect(() => {
    if (!stale) return;
    forget(sid, "actor");
    setStore(new ActorStore(link));
  }, [stale]);

  const home = `${lang === "en" ? "/en" : ""}/prove/`;
  if (stale) return <p class="wrap pv-loading">{t.loading}</p>;
  if (left) return <Notice title={t.tDeleted} text={t.tChange} href={home} link={t.goHome} />;
  if (problem === "not_found") return <Notice title={t.goneTitle} text={t.goneText} href={home} link={t.goHome} />;
  if (problem === "not_allowed") return <Notice title={t.goneTitle} text={t.goneText} href={home} link={t.goHome} />;
  if (problem === "inactive") return <Notice title={t.inactiveTitle} text={t.inactiveText} href={home} link={t.goHome} />;
  if (!view) return <p class="wrap pv-loading">{problem ? errorText(t, problem) : t.loading}</p>;

  const props: Props = { t, lang, today, store, view };
  return (
    <div class="wrap pv-actor">
      <header class="pv-ahead">
        <div class="eyebrow">{t.tEyebrow(view.organiser)}</div>
        <h1>{view.title}</h1>
        {view.note && <p class="pv-ahead__note">{view.note}</p>}
      </header>
      {problem && (
        <p class="callout callout--warn" role="alert">
          {errorText(t, problem)}
        </p>
      )}
      <Care t={t} lang={lang} />
      {view.me ? (
        <>
          <Mine {...props} />
          <Roles {...props} />
          <Reply {...props} />
          <Others {...props} />
          <About
            {...props}
            toast={setToast}
            onLeft={() => (forget(sid, "actor"), setLeft(true))}
            onOther={() => {
              forget(sid, "actor");
              setStore(new ActorStore(link));
            }}
            canChange={link.startsWith("a")}
          />
        </>
      ) : (
        <Who {...props} />
      )}
      <Toast t={t} toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}

function Who({ t, lang, store, view }: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const join = async (body: { name: string } | { person: string }) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await store.join(body);
      window.scrollTo({ top: 0 });
    } catch (e) {
      const p = e as ApiProblem;
      setError(p.code === "name_taken" ? (p.body.claimed ? t.tTaken(name.trim()) : t.tTakenFree) : errorText(t, p.code));
      setBusy(false);
      if (p.code === "name_taken") void store.refresh();
    }
  };
  return (
    <section class="pv-card pv-who">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) void join({ name: name.trim() });
        }}
      >
        <Field label={t.tWho} hint={t.tWhoText} error={error}>
          {(id, by) => <input id={id} aria-describedby={by} class="pv-input pv-input--big" required maxLength={LIMITS.name} value={name} placeholder={t.tNamePh} autocomplete="given-name" autocapitalize="words" onInput={(e) => setName(e.currentTarget.value)} />}
        </Field>
        <Button type="submit" look="dark" class="pv-wide" disabled={busy || !name.trim()}>
          {t.tContinue}
        </Button>
      </form>
      {view.names.length > 0 && (
        <div class="pv-names">
          <p class="pv-label">{t.tPick}</p>
          <div>
            {view.names.map((n) => (
              <Button key={n.id} disabled={busy} onClick={() => void join({ person: n.id })}>
                {n.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      <p class="pv-hint">
        <a href={`${lang === "en" ? "/en" : ""}/privacy/#prove`}>{t.tPrivacy}</a>
      </p>
    </section>
  );
}

/** The confirmed rehearsals, first: once the plan is out, it is what people open the page for. */
function Mine({ t, lang, today, view }: Props) {
  const dates = view.dates.filter((d) => d.day >= today && d.status !== "open");
  if (!dates.length) return null;
  const event = (d: ActorDate) => {
    const mine = d.scenes.filter((s) => s.mine);
    return calendarEvent({ ...d }, mine.length ? mine : d.scenes, view.title, lang);
  };
  // In the calendar go the rehearsals where one is expected, or all if the scenes are not decided.
  const wanted = dates.filter((d) => d.status === "confirmed" && (!d.scenes.length || d.scenes.some((s) => s.mine)));
  return (
    <section class="pv-asec" aria-labelledby="mine">
      <div class="pv-asec__head">
        <h2 id="mine">{t.tMine}</h2>
        <p>{t.tMineText}</p>
      </div>
      <ul class="pv-mines">
        {dates.map((d) => {
          const needed = d.scenes.filter((s) => s.mine === "needed");
          const welcome = d.scenes.filter((s) => s.mine === "welcome");
          const off = d.status === "cancelled";
          const expected = !off && (needed.length > 0 || !d.scenes.length);
          return (
            <li key={d.id} class={off ? "is-cancelled" : expected || welcome.length ? "is-mine" : "is-free"}>
              <DayBlock day={d.day} lang={lang} />
              <div>
                <p class="pv-mines__when">
                  <b class="mono">{timeRange(d)}</b>
                  {off && <span class="pv-badge pv-badge--cancelled">{t.cancelled}</span>}
                </p>
                {(d.place || d.note) && <p class="pv-hint">{[d.place, d.note].filter(Boolean).join(" · ")}</p>}
                {off ? (
                  <p>{t.tCancelledNote}</p>
                ) : !d.scenes.length ? (
                  <p>{t.tNoScenes}</p>
                ) : (
                  <>
                    {needed.length > 0 && (
                      <p>
                        {t.tCalled} <b>{joinNames(needed.map((s) => s.name), lang)}</b>
                      </p>
                    )}
                    {welcome.length > 0 && (
                      <p>
                        {t.tWelcome} <b>{joinNames(welcome.map((s) => s.name), lang)}</b>
                      </p>
                    )}
                    {!needed.length && !welcome.length && <p class="pv-hint">{t.tNotCalled}</p>}
                  </>
                )}
                {expected && view.me?.answers[d.id]?.state === "no" && <p class="pv-error">{t.tSaidNo}</p>}
                {(expected || welcome.length > 0) && !off && (
                  <a class="pv-textbtn" href={googleCalendarUrl(event(d), Intl.DateTimeFormat().resolvedOptions().timeZone)} target="_blank" rel="noopener noreferrer">
                    {t.tGoogle}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {wanted.length > 0 && (
        <Button icon="calendar" class="pv-wide" onClick={() => download(`${fileName(`${t.pPrintTitle} ${view.title}`)}.ics`, icsCalendar(view.title, dates.filter((d) => d.status === "cancelled" || wanted.includes(d)).map(event)), "text/calendar;charset=utf-8")}>
          {t.tAllCalendar}
        </Button>
      )}
    </section>
  );
}

function Roles({ t, store, view }: Props) {
  const mine = view.me!.roles;
  const [open, setOpen] = useState(mine.length === 0);
  if (!view.characters.length) return null;
  const names = view.characters.filter((c) => mine.includes(c.id)).map((c) => c.name);
  if (!open)
    return (
      <section class="pv-asec pv-roles-closed">
        <p>
          <span class="pv-hint">{t.tRoles}</span>
          <b>{names.join(", ") || t.tRolesNone}</b>
        </p>
        <Button small onClick={() => setOpen(true)}>
          {t.tRolesEdit}
        </Button>
      </section>
    );
  return (
    <section class="pv-asec" aria-labelledby="roles">
      <div class="pv-asec__head">
        <h2 id="roles">{t.tRoles}</h2>
        <p>{t.tRolesText}</p>
      </div>
      <div class="pv-pick pv-pick--big" role="group" aria-labelledby="roles">
        {view.characters.map((c) => {
          const on = mine.includes(c.id);
          return (
            <label key={c.id}>
              <input type="checkbox" checked={on} onChange={() => store.edit({ roles: on ? mine.filter((r) => r !== c.id) : [...mine, c.id] })} />
              <span>
                {c.name}
                {c.taken && !on && <small>{t.tRolesTaken}</small>}
              </span>
            </label>
          );
        })}
      </div>
    </section>
  );
}

function Reply({ t, lang, today, store, view }: Props) {
  const answers = view.me!.answers;
  const dates = view.dates.filter((d) => d.day >= today && d.status !== "cancelled");
  const left = dates.filter((d) => !answers[d.id]);
  const late = view.deadline && view.deadline < today;
  const months = [...new Set(dates.map((d) => monthLabel(d.day, lang)))];
  return (
    <section class="pv-asec" aria-labelledby="when">
      <div class="pv-asec__head">
        <h2 id="when">{t.tWhen}</h2>
        {view.deadline && dates.length > 0 && <p class={late ? "pv-late" : ""}>{late ? t.tDeadlineLate(dayLabel(view.deadline, lang), view.organiser) : t.tDeadline(dayLabel(view.deadline, lang))}</p>}
        {!dates.length && <p>{view.dates.length ? t.tNoneLeft : t.tNoDates}</p>}
      </div>
      {months.map((m) => (
        <div key={m}>
          <h3 class="pv-month">{m}</h3>
          <ul class="pv-asks">
            {dates
              .filter((d) => monthLabel(d.day, lang) === m)
              .map((d) => (
                <DateAsk key={d.id} t={t} lang={lang} store={store} view={view} date={d} answer={answers[d.id]} />
              ))}
          </ul>
        </div>
      ))}
      {left.length > 1 && (
        <Button class="pv-wide" icon="yes" onClick={() => store.edit({ answers: Object.fromEntries(left.map((d) => [d.id, { state: "yes" as const, note: "" }])) })}>
          {t.tAllYes} ({left.length})
        </Button>
      )}
      {dates.length > 0 && (
        <div class={`pv-foot ${left.length ? "" : "is-done"}`} role="status">
          <span class="pv-foot__bar" aria-hidden="true">
            <i style={{ width: `${((dates.length - left.length) / dates.length) * 100}%` }} />
          </span>
          <span class="pv-foot__t">
            <b>{left.length ? t.tLeft(left.length) : t.tAllDone}</b>
            <span class={`pv-save pv-save--${store.save}`}>
              <Icon name={store.save === "saved" ? "yes" : store.save === "waiting" ? "warn" : "none"} size={14} weight={2.6} />
              {store.save === "waiting" ? t.unsaved : store.save === "saving" ? t.saving : Object.keys(answers).length ? t.saved : t.tAutoSave}
            </span>
          </span>
        </div>
      )}
    </section>
  );
}

function DateAsk({ t, lang, store, view, date: d, answer }: { t: Strings; lang: Lang; store: ActorStore; view: ActorView; date: ActorDate; answer: Answer | undefined }) {
  const [note, setNote] = useState(answer?.note ?? "");
  const [open, setOpen] = useState(!!answer?.note);
  const commit = () => answer && note.trim() !== answer.note && store.edit({ answers: { [d.id]: { ...answer, note: note.trim() } } });
  const others = view.others?.map((o) => ({ name: o.name, state: o.answers[d.id] })).filter((o) => o.state) ?? [];
  return (
    <li class={`pv-ask ${answer ? `is-${answer.state}` : ""}`}>
      <div class="pv-ask__top">
        <DayBlock day={d.day} lang={lang} />
        <div>
          <p class="pv-ask__when">
            {capital(dayLabel(d.day, lang))}
            {d.status === "confirmed" && <span class="pv-badge pv-badge--confirmed">{t.confirmed}</span>}
          </p>
          <p>
            <span class="mono">{timeRange(d)}</span>
            {d.place && ` · ${d.place}`}
          </p>
          {d.note && <p class="pv-hint">{d.note}</p>}
        </div>
      </div>
      <fieldset class="pv-reply">
        <legend class="pv-sr">{t.tAnswerFor(dayLabel(d.day, lang))}</legend>
        {(["yes", "maybe", "no"] as const).map((s) => (
          <label key={s} class={`is-${s}`}>
            <input type="radio" name={`a-${d.id}`} checked={answer?.state === s} onChange={() => store.edit({ answers: { [d.id]: { state: s, note: note.trim() } } })} />
            <span>
              <Icon name={s} size={19} weight={2.6} />
              {t[s]}
            </span>
          </label>
        ))}
      </fieldset>
      {answer &&
        (open ? (
          <input class="pv-input pv-ask__note" aria-label={t.tNoteFor(dayLabel(d.day, lang))} maxLength={LIMITS.answerNote} placeholder={t.tNotePh} value={note} onInput={(e) => setNote(e.currentTarget.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />
        ) : (
          <button type="button" class="pv-textbtn" onClick={() => setOpen(true)}>
            {t.tAddNote}
          </button>
        ))}
      {others.length > 0 && (
        <p class="pv-ask__others">
          {others.map((o) => (
            <span key={o.name}>
              <Mark t={t} state={o.state} size={13} /> {o.name}
            </span>
          ))}
        </p>
      )}
    </li>
  );
}

/** How many have answered, if the organiser shows it: the detail is under every date. */
function Others({ t, view }: Props) {
  const list = view.others?.filter((o) => !Object.keys(o.answers).length) ?? [];
  if (!list.length) return null;
  return (
    <p class="pv-hint">
      {t.tOthers}: {list.map((o) => o.name).join(", ")} ({t.none.toLowerCase()})
    </p>
  );
}

function About({ t, lang, store, view, toast, onLeft, onOther, canChange }: Props & { toast: (d: ToastData) => void; onLeft: () => void; onOther: () => void; canChange: boolean }) {
  const [open, setOpen] = useState<"" | "link" | "name" | "delete" | "other">("");
  const [name, setName] = useState(view.me!.name);
  const [error, setError] = useState("");
  const close = () => setOpen("");
  const rename = async () => {
    setError("");
    try {
      await store.rename(name.trim());
      close();
    } catch (e) {
      setError((e as ApiProblem).code === "name_taken" ? t.aNameTaken : errorText(t, (e as ApiProblem).code));
    }
  };
  return (
    <section class="pv-about">
      <p>
        <b>{view.me!.name}</b> · {t.tChange}
      </p>
      <div class="pv-row">
        <button type="button" class="pv-textbtn" onClick={() => setOpen("name")}>
          {t.tRename}
        </button>
        <button type="button" class="pv-textbtn" onClick={() => setOpen("link")}>
          {t.tPersonal}
        </button>
        {canChange && (
          <button type="button" class="pv-textbtn" onClick={() => setOpen("other")}>
            {t.tNotYou}
          </button>
        )}
        <button type="button" class="pv-textbtn is-danger" onClick={() => setOpen("delete")}>
          {t.tDelete}
        </button>
      </div>
      <p class="pv-hint">
        {t.tExpires(dayLabel(view.expires, lang))} <a href={`${lang === "en" ? "/en" : ""}/privacy/#prove`}>{t.tPrivacy}</a>
      </p>
      {open === "link" && (
        <Dialog t={t} title={t.tPersonal} onClose={close}>
          <p>{t.tPersonalText}</p>
          <LinkBox t={t} url={pageUrl("rispondi", store.token, lang)} label={view.me!.name} />
        </Dialog>
      )}
      {open === "name" && (
        <Dialog
          t={t}
          title={t.tRename}
          onClose={close}
          footer={
            <>
              <Button onClick={close}>{t.cancel}</Button>
              <Button look="dark" type="submit" form="rename" disabled={!name.trim()}>
                {t.save}
              </Button>
            </>
          }
        >
          <form id="rename" onSubmit={(e) => (e.preventDefault(), void rename())}>
            <Field label={t.tWho} error={error}>
              {(id, by) => <input id={id} aria-describedby={by} data-focus class="pv-input" maxLength={LIMITS.name} value={name} onInput={(e) => setName(e.currentTarget.value)} />}
            </Field>
          </form>
        </Dialog>
      )}
      {open === "other" && <Ask t={t} title={t.tNotYou} text={t.tNotYouText} yes={t.tContinue} onClose={close} onYes={onOther} />}
      {open === "delete" && (
        <Ask
          t={t}
          title={t.tDelete}
          text={t.tDeleteAsk}
          yes={t.tDeleteYes}
          onClose={close}
          onYes={async () => {
            try {
              await store.leave();
              onLeft();
            } catch (e) {
              toast({ text: errorText(t, (e as ApiProblem).code) });
              close();
            }
          }}
        />
      )}
    </section>
  );
}

export function mount(el: HTMLElement, lang: Lang): void {
  window.addEventListener("hashchange", () => location.reload());
  el.replaceChildren();
  render(<Actor lang={lang} link={tokenHere()} />, el);
}
