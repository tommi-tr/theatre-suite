import { useState } from "preact/hooks";
import { capital, dayLabel, dayShort, fitOn, fitText, joinNames, missingPeople, reminderMessage, shortNames, sortDates, timeRange, type Answer, type RehearsalDate, type Scene, type SceneFit } from "@theatre-suite/rehearsals";
import { LIMITS, type OrganiserPerson } from "../lib/prove/model";
import { pageUrl } from "./client";
import { AnswerGrid } from "./grid";
import type { TabProps } from "./organiser";
import { Ask, Button, Dialog, Empty, errorText, Field, Icon, LinkBox, Mark, TextBox } from "./ui";

/** Tab 3: who is there on every date, and what can then be rehearsed. */
export function Answers(p: TabProps) {
  const { t, lang, today, view, board, goTo, invite } = p;
  const [open, setOpen] = useState("");
  const [cell, setCell] = useState<{ person: string; date: string } | null>(null);
  const [person, setPerson] = useState("");
  const [dialog, setDialog] = useState<"" | "remind" | "add">("");
  const dates = sortDates(view.doc.dates).filter((d) => d.day >= today);
  const missing = missingPeople(board, today);
  const names = shortNames(view.people);
  const fitsOn = (d: string) => board.scenes.map((s) => ({ s, fit: fitOn(s, d, view.people) }));
  const shown = dates.find((d) => d.id === open);
  const link = pageUrl("rispondi", view.actorsToken, view.doc.lang);

  const dialogs = (
    <>
      {dialog === "add" && <AddPerson {...p} onClose={() => setDialog("")} />}
      {dialog === "remind" && (
        <Dialog t={t} title={t.aReminderTitle} onClose={() => setDialog("")}>
          <TextBox t={t} label={t.iMessage} text={reminderMessage(board, { title: view.doc.title, deadline: view.doc.deadline, link }, today, view.doc.lang)} />
        </Dialog>
      )}
      {cell && <CellDialog {...p} person={view.people.find((x) => x.id === cell.person)} date={view.doc.dates.find((d) => d.id === cell.date)} onClose={() => setCell(null)} />}
      {person && <PersonDialog {...p} person={view.people.find((x) => x.id === person)} onClose={() => setPerson("")} />}
    </>
  );

  if (!view.people.length)
    return (
      <>
        <Empty title={t.aEmptyTitle} text={t.aEmptyText}>
          <Button look="dark" icon="share" onClick={invite}>
            {t.invite}
          </Button>
          <Button icon="plus" onClick={() => setDialog("add")}>
            {t.aAddPerson}
          </Button>
        </Empty>
        {dialogs}
      </>
    );

  return (
    <>
      <div class="pv-status">
        <p>
          <b>{missing.length ? t.aSome(view.people.length - missing.length, view.people.length) : t.aAll(view.people.length)}.</b>{" "}
          {missing.length > 0 && `${t.aMissing} ${joinNames(missing.map((m) => names.get(m.person.id) ?? ""), lang)}.`}
        </p>
        <div class="pv-row">
          {missing.length > 0 && dates.length > 0 && (
            <Button small icon="text" onClick={() => setDialog("remind")}>
              {t.aReminder}
            </Button>
          )}
          <Button small icon="plus" onClick={() => setDialog("add")}>
            {t.aAddPerson}
          </Button>
        </div>
      </div>
      {dates.length === 0 ? (
        <Empty title={t.aNoDates} text={t.dEmptyText}>
          <Button look="dark" icon="plus" onClick={() => goTo("dates")}>
            {t.dAddTitle}
          </Button>
        </Empty>
      ) : (
        <>
          <AnswerGrid
            t={t}
            lang={lang}
            dates={dates}
            people={view.people}
            onPerson={setPerson}
            onCell={(person, date) => setCell({ person, date })}
            scenes={
              board.scenes.length
                ? {
                    of: (d) => {
                      const f = fitsOn(d);
                      return { full: f.filter((x) => x.fit.state === "full").length, maybe: f.filter((x) => x.fit.state === "maybe").length, all: f.length };
                    },
                    open,
                    onOpen: setOpen,
                  }
                : undefined
            }
          />
          {shown && (
            <section class="pv-card pv-dayscenes" aria-labelledby="dayscenes">
              <h2 id="dayscenes" class="pv-card__t">
                {capital(dayLabel(shown.day, lang))}, <span class="mono">{timeRange(shown)}</span>
              </h2>
              <Possible {...p} fits={fitsOn(shown.id)} />
            </section>
          )}
        </>
      )}
      <Notes {...p} dates={dates} />
      {dialogs}
    </>
  );
}

/** The scenes of a date in three groups: complete, complete with the maybes, and why not. */
function Possible({ t, lang, board, fits }: TabProps & { fits: Array<{ s: Scene; fit: SceneFit }> }) {
  const group = (state: SceneFit["state"], title: string) => {
    const list = fits.filter((f) => f.fit.state === state);
    return (
      list.length > 0 && (
        <div class={`pv-possible pv-possible--${state}`}>
          <h2>
            <Icon name={state === "full" ? "yes" : state === "maybe" ? "maybe" : "no"} size={15} weight={2.6} /> {title}
          </h2>
          <ul>
            {list.map(({ s, fit }) => (
              <li key={s.id}>
                {s.name}
                {state !== "full" && <span class="pv-hint">{fitText(fit, board, lang)}</span>}
              </li>
            ))}
          </ul>
        </div>
      )
    );
  };
  return (
    <div class="pv-possibles">
      {group("full", t.aCan)}
      {group("maybe", t.aCanMaybe)}
      {group("no", t.aCannot)}
    </div>
  );
}

/** Every note in one place: they are easy to miss inside the table. */
function Notes({ t, lang, view, dates }: TabProps & { dates: RehearsalDate[] }) {
  const list = dates.flatMap((d) => view.people.filter((p) => p.answers[d.id]?.note).map((p) => ({ d, p, a: p.answers[d.id] })));
  if (!list.length) return null;
  return (
    <section class="pv-notes" aria-labelledby="notes">
      <h2 id="notes" class="pv-h2">
        {t.notesTitle}
      </h2>
      <ul>
        {list.map(({ d, p, a }) => (
          <li key={d.id + p.id}>
            <Mark t={t} state={a.state} size={15} />
            <span class="pv-notes__w">
              {dayShort(d.day, lang)} · {p.name}
            </span>
            <span>{a.note}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function CellDialog({ t, lang, store, toast, person, date, onClose }: TabProps & { person: OrganiserPerson | undefined; date: RehearsalDate | undefined; onClose: () => void }) {
  const now = date && person?.answers[date.id];
  const [state, setState] = useState<Answer["state"] | "none">(now?.state ?? "none");
  const [note, setNote] = useState(now?.note ?? "");
  if (!person || !date) return null;
  return (
    <Dialog
      t={t}
      title={person.name}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button
            look="dark"
            onClick={() => {
              void store.editPerson(person.id, { answers: { [date.id]: state === "none" ? null : { state, note: note.trim() } } }).catch((e: Error) => toast({ text: errorText(t, e.message) }));
              onClose();
            }}
          >
            {t.save}
          </Button>
        </>
      }
    >
      <p class="pv-cellwhen">
        {dayLabel(date.day, lang)}, <span class="mono">{timeRange(date)}</span>
      </p>
      <fieldset class="pv-reply pv-reply--four">
        <legend class="pv-label">{t.aCorrect}</legend>
        {(["yes", "maybe", "no", "none"] as const).map((s) => (
          <label key={s} class={`is-${s}`}>
            <input type="radio" name="state" checked={state === s} onChange={() => setState(s)} />
            <span>
              <Icon name={s} size={18} weight={2.6} />
              {s === "none" ? "–" : t[s]}
              {s === "none" && <span class="pv-sr">{t.none}</span>}
            </span>
          </label>
        ))}
      </fieldset>
      {state !== "none" && <Field label={`${t.aNoteOf} (${t.optional})`}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.answerNote} value={note} onInput={(e) => setNote(e.currentTarget.value)} />}</Field>}
    </Dialog>
  );
}

function PersonDialog({ t, view, store, toast, person, onClose }: TabProps & { person: OrganiserPerson | undefined; onClose: () => void }) {
  const [name, setName] = useState(person?.name ?? "");
  const [link, setLink] = useState("");
  const [error, setError] = useState("");
  const [ask, setAsk] = useState(false);
  if (!person) return null;
  const problem = (e: Error) => setError(e.message === "name_taken" ? t.aNameTaken : errorText(t, e.message));
  if (ask)
    return (
      <Ask
        t={t}
        title={t.aPersonRemove}
        text={t.aPersonRemoveAsk(person.name)}
        yes={t.remove}
        onClose={() => setAsk(false)}
        onYes={async () => {
          await store.removePerson(person.id).catch((e: Error) => toast({ text: errorText(t, e.message) }));
          onClose();
        }}
      />
    );
  const save = async () => {
    setError("");
    try {
      if (name.trim() && name.trim() !== person.name) await store.editPerson(person.id, { name: name.trim() });
      onClose();
    } catch (e) {
      problem(e as Error);
    }
  };
  return (
    <Dialog
      t={t}
      title={person.name}
      onClose={onClose}
      footer={
        <>
          <span class="pv-foot__left">
            <Button look="danger" small icon="trash" onClick={() => setAsk(true)}>
              {t.aPersonRemove}
            </Button>
          </span>
          <Button look="dark" disabled={!name.trim()} onClick={() => void save()}>
            {t.done}
          </Button>
        </>
      }
    >
      <Field label={t.scName} error={error}>
        {(id, by) => <input id={id} aria-describedby={by} class="pv-input" maxLength={LIMITS.name} value={name} onInput={(e) => setName(e.currentTarget.value)} />}
      </Field>
      {view.doc.characters.length > 0 && (
        <fieldset class="pv-pick">
          <legend class="pv-label">{t.aPersonRoles}</legend>
          {view.doc.characters.map((c) => {
            const on = person.roles.includes(c.id);
            return (
              <label key={c.id}>
                <input type="checkbox" checked={on} onChange={() => void store.editPerson(person.id, { roles: on ? person.roles.filter((r) => r !== c.id) : [...person.roles, c.id] }).catch(problem)} />
                <span>{c.name}</span>
              </label>
            );
          })}
        </fieldset>
      )}
      <div class="pv-sub">
        <h3>{t.aPersonLink}</h3>
        {link ? (
          <LinkBox t={t} url={pageUrl("rispondi", link, view.doc.lang)} label={person.name} />
        ) : (
          <>
            <p class="pv-hint">{t.aPersonLinkText}</p>
            <Button small icon="key" onClick={() => void store.newLink({ person: person.id }).then((r) => setLink(r.token), problem)}>
              {t.aPersonLinkMake}
            </Button>
          </>
        )}
      </div>
    </Dialog>
  );
}

function AddPerson({ t, store, onClose }: TabProps & { onClose: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const add = async (e: Event) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      await store.addPerson(name.trim());
      onClose();
    } catch (x) {
      setError((x as Error).message === "name_taken" ? t.aNameTaken : errorText(t, (x as Error).message));
      setBusy(false);
    }
  };
  return (
    <Dialog
      t={t}
      title={t.aAddPerson}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button look="dark" type="submit" form="add-person" disabled={!name.trim() || busy}>
            {t.add}
          </Button>
        </>
      }
    >
      <form id="add-person" onSubmit={add}>
        <Field label={t.scName} hint={t.aAddPersonHint} error={error}>
          {(id, by) => <input id={id} aria-describedby={by} data-focus class="pv-input" maxLength={LIMITS.name} value={name} placeholder={t.aPersonPh} autocomplete="off" onInput={(e) => setName(e.currentTarget.value)} />}
        </Field>
      </form>
    </Dialog>
  );
}
