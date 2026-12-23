import { Fragment } from "preact";
import { useState } from "preact/hooks";
import { answerOf, dayLabel, dayShort, fitOn, fitText, joinNames, missingPeople, reminderMessage, shortNames, sortDates, timeRange, totalsFor, type Answer, type RehearsalDate, type Scene, type SceneFit } from "@theatre-suite/rehearsals";
import { LIMITS, type OrganiserPerson } from "../lib/prove/model";
import { pageUrl } from "./client";
import type { TabProps } from "./organiser";
import { Ask, Button, Dialog, Empty, errorText, Field, Icon, LinkBox, Mark, tableFocus, tableKeys, TextBox } from "./ui";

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
        <div class="pv-scroll" tabIndex={-1}>
          <table class="pv-grid" onKeyDown={tableKeys} onFocusCapture={tableFocus}>
            <thead>
              <tr>
                <th scope="col" class="pv-stick">
                  <span class="pv-sr">{t.when}</span>
                </th>
                {view.people.map((x) => (
                  <th key={x.id} scope="col" class="pv-grid__p">
                    <button type="button" onClick={() => setPerson(x.id)} title={x.name}>
                      <span>{names.get(x.id)}</span>
                    </button>
                  </th>
                ))}
                <th scope="col" class="pv-grid__t">
                  {t.aPresent}
                </th>
                {board.scenes.length > 0 && (
                  <th scope="col" class="pv-grid__s">
                    {t.aScenes}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {dates.map((d, r) => {
                const n = totalsFor(view.people, d.id);
                const fits = board.scenes.map((s) => ({ s, fit: fitOn(s, d.id, view.people) }));
                const full = fits.filter((f) => f.fit.state === "full").length;
                const maybe = fits.filter((f) => f.fit.state === "maybe").length;
                return (
                  <Fragment key={d.id}>
                    <tr class={d.status === "cancelled" ? "is-cancelled" : ""}>
                      <th scope="row" class="pv-stick">
                        <span class="pv-grid__d">{dayShort(d.day, lang)}</span>
                        <span class="pv-grid__h mono">{d.time}</span>
                        {d.status !== "open" && (
                          <span class={`pv-dot pv-dot--${d.status}`} title={t[d.status]}>
                            <span class="pv-sr">{t[d.status]}</span>
                          </span>
                        )}
                      </th>
                      {view.people.map((x, i) => {
                        const state = answerOf(x, d.id);
                        const note = x.answers[d.id]?.note;
                        return (
                          <td key={x.id}>
                            <button
                              type="button"
                              class={`pv-cell pv-cell--${state}`}
                              data-cell={`${r},${i}`}
                              tabIndex={r === 0 && i === 0 ? 0 : -1}
                              title={`${x.name}, ${dayShort(d.day, lang)}: ${t[state]}${note ? ` · ${note}` : ""}`}
                              aria-label={`${x.name}, ${dayLabel(d.day, lang)}: ${t[state]}${note ? `, ${t.aHasNote}: ${note}` : ""}`}
                              onClick={() => setCell({ person: x.id, date: d.id })}
                            >
                              <Icon name={state} size={17} weight={2.6} />
                              {note && <i class="pv-cell__note" />}
                            </button>
                          </td>
                        );
                      })}
                      <td class="pv-grid__t">
                        <Attendance t={t} n={n} total={view.people.length} />
                      </td>
                      {board.scenes.length > 0 && (
                        <td class="pv-grid__s">
                          <button type="button" class="pv-more" aria-expanded={open === d.id} aria-label={`${dayLabel(d.day, lang)}: ${t.aScenes} ${t.aScenesOf(full, fits.length)}. ${open === d.id ? t.aHide : t.aShow}`} onClick={() => setOpen(open === d.id ? "" : d.id)}>
                            <b>{t.aScenesOf(full, fits.length)}</b>
                            {maybe > 0 && <span class="pv-more__m">{t.aWithMaybe(maybe)}</span>}
                            <Icon name={open === d.id ? "up" : "down"} size={16} />
                          </button>
                        </td>
                      )}
                    </tr>
                    {open === d.id && (
                      <tr class="pv-grid__open">
                        <td colSpan={view.people.length + 3}>
                          <Possible {...p} fits={fits} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Notes {...p} dates={dates} />
      {dialogs}
    </>
  );
}

function Attendance({ t, n, total }: { t: TabProps["t"]; n: ReturnType<typeof totalsFor>; total: number }) {
  return (
    <span class="pv-att" role="img" aria-label={`${n.yes} ${t.yes}, ${n.maybe} ${t.maybe}, ${n.no} ${t.no}, ${n.none} ${t.none}`}>
      <span class="pv-att__bar">
        {(["yes", "maybe", "no"] as const).map((s) => n[s] > 0 && <i key={s} class={`is-${s}`} style={{ width: `${(n[s] / total) * 100}%` }} />)}
      </span>
      <span class="mono">
        {n.yes}/{total}
      </span>
    </span>
  );
}

/** The scenes of a date in three groups: complete, complete with the maybes, and why not. */
function Possible({ t, lang, board, fits }: TabProps & { fits: Array<{ s: Scene; fit: SceneFit }> }) {
  const group = (state: SceneFit["state"], title: string) => {
    const list = fits.filter((f) => f.fit.state === state);
    return (
      list.length > 0 && (
        <div class={`pv-possible pv-possible--${state}`}>
          <h3>
            <Icon name={state === "full" ? "yes" : state === "maybe" ? "maybe" : "no"} size={15} weight={2.6} /> {title}
          </h3>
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
