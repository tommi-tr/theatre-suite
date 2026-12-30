import { Fragment } from "preact";
import { useRef, useState } from "preact/hooks";
import { BardoReadError, cycleRole, dropCharacter, mergeBardo, playersOf, readBardo, SCENE_MINUTES, shortNames, type Character, type Scene } from "@theatre-suite/rehearsals";
import { LIMITS, newId } from "../lib/prove/model";
import type { TabProps } from "./organiser";
import { Button, Dialog, Empty, errorText, Field, Icon, IconButton, onEnter, tableFocus, tableKeys } from "./ui";

/** Largest script read: a play with every version inside is far smaller. */
const MAX_SCRIPT = 40 * 1024 * 1024;

/** Tab 2: characters × scenes, from a Bardo script or typed by hand. */
export function Scenes(p: TabProps) {
  const { t, view, store, toast } = p;
  const { doc } = view;
  const [open, setOpen] = useState<"" | "chars" | "scene">("");
  const [scene, setScene] = useState<Scene | null>(null);
  const [character, setCharacter] = useState<Character | null>(null);
  const [problem, setProblem] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const read = async (f: File | undefined) => {
    if (!f) return;
    setProblem("");
    try {
      if (f.size > MAX_SCRIPT) throw new Error(t.bBig);
      const script = readBardo(await f.text(), doc.lang);
      const m = mergeBardo(doc, script, newId);
      if (m.scenes.length > LIMITS.scenes || m.characters.length > LIMITS.characters) throw new Error(t.bLimit);
      const before = { characters: doc.characters, scenes: doc.scenes, plan: doc.plan };
      store.change((d) => ({ ...d, characters: m.characters, scenes: m.scenes }));
      toast({ text: t.bDone(m.added.scenes, m.added.characters, m.updated, m.detached), undo: () => store.change((d) => ({ ...d, ...before })) });
    } catch (e) {
      setProblem(e instanceof BardoReadError ? { "not-bardo": t.bNot, newer: t.bNewer, empty: t.bEmpty }[e.problem] : (e as Error).message);
    }
  };

  const fromBardo = (look: "dark" | "line") => (
    <Button look={look} icon="file" onClick={() => file.current?.click()}>
      {doc.scenes.some((s) => s.bardoId) ? t.scBardoAgain : t.scBardo}
    </Button>
  );
  const empty = !doc.scenes.length && !doc.characters.length;

  return (
    <>
      <input
        ref={file}
        type="file"
        accept=".bardo,application/json"
        class="pv-sr"
        tabIndex={-1}
        aria-label={t.scBardo}
        onChange={(e) => {
          void read(e.currentTarget.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      {empty ? (
        <Empty title={t.scEmptyTitle} text={t.scEmptyText}>
          {fromBardo("dark")}
          <Button icon="pencil" onClick={() => setOpen("chars")}>
            {t.scByHand}
          </Button>
        </Empty>
      ) : (
        <div class="pv-row pv-bar">
          <Button icon="plus" onClick={() => setOpen("scene")} disabled={doc.scenes.length >= LIMITS.scenes}>
            {t.scAddScene}
          </Button>
          <Button icon="plus" onClick={() => setOpen("chars")} disabled={doc.characters.length >= LIMITS.characters}>
            {t.scAddChars}
          </Button>
          {fromBardo("line")}
        </div>
      )}
      <p class={`pv-hint ${empty ? "pv-hint--center" : ""}`}>{t.scBardoHint}</p>
      {problem && (
        <p class="callout callout--warn" role="alert">
          {problem}
        </p>
      )}
      {doc.scenes.length > 0 && doc.characters.length === 0 && <p class="callout">{t.scNoChars}</p>}
      {!empty && <Matrix {...p} onScene={setScene} onCharacter={setCharacter} />}
      {doc.characters.length > 0 && <Cast {...p} />}
      {open === "chars" && <AddCharacters {...p} onClose={() => setOpen("")} />}
      {open === "scene" && <SceneDialog {...p} scene={null} onClose={() => setOpen("")} />}
      {scene && <SceneDialog {...p} scene={scene} onClose={() => setScene(null)} />}
      {character && <CharacterDialog {...p} character={character} onClose={() => setCharacter(null)} />}
    </>
  );
}

function Matrix({ t, view, store, onScene, onCharacter }: TabProps & { onScene: (s: Scene) => void; onCharacter: (c: Character) => void }) {
  const { characters, scenes } = view.doc;
  return (
    <>
      <p class="pv-legend">
        <span>{t.scLegend}</span>
        <span>
          <i class="pv-role is-needed" /> {t.scNeeded}
        </span>
        <span>
          <i class="pv-role is-welcome" /> {t.scWelcome}
        </span>
      </p>
      <div class="pv-scroll" tabIndex={-1}>
        <table class="pv-matrix" onKeyDown={tableKeys} onFocusCapture={tableFocus}>
          <thead>
            <tr>
              <th scope="col" class="pv-stick">
                {t.scScene}
              </th>
              {characters.map((c) => (
                <th key={c.id} scope="col" class="pv-vert">
                  <button type="button" title={`${t.edit}: ${c.name}`} onClick={() => onCharacter(c)}>
                    <span>{c.name}</span>
                  </button>
                </th>
              ))}
              <th scope="col" class="pv-num">
                {t.scMinutesShort}
              </th>
              <th scope="col" class="pv-num">
                {t.scTimesShort}
              </th>
            </tr>
          </thead>
          <tbody>
            {scenes.map((s, r) => (
              <Fragment key={s.id}>
                {s.act && s.act !== scenes[r - 1]?.act && (
                  <tr class="pv-act">
                    <th colSpan={characters.length + 3} scope="colgroup">
                      <span>{s.act}</span>
                    </th>
                  </tr>
                )}
                <tr>
                  <th scope="row" class="pv-stick">
                    <button type="button" class="pv-rowname" onClick={() => onScene(s)} title={`${t.edit}: ${s.name}`}>
                      {s.name}
                    </button>
                  </th>
                  {characters.map((c, i) => {
                    const state = s.needed.includes(c.id) ? "needed" : s.welcome.includes(c.id) ? "welcome" : "not";
                    return (
                      <td key={c.id}>
                        <button
                          type="button"
                          class="pv-rolecell"
                          data-cell={`${r},${i}`}
                          tabIndex={r === 0 && i === 0 ? 0 : -1}
                          aria-label={`${c.name}, ${s.name}: ${{ needed: t.scNeeded, welcome: t.scWelcome, not: t.scNot }[state]}`}
                          onClick={() => store.change((d) => ({ ...d, scenes: d.scenes.map((x) => (x.id === s.id ? cycleRole(x, c.id) : x)) }))}
                        >
                          <i class={`pv-role is-${state}`} />
                        </button>
                      </td>
                    );
                  })}
                  <td class="pv-num mono">{s.minutes}</td>
                  <td class="pv-num mono">{s.times}</td>
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Cast({ t, view, store, toast }: TabProps) {
  const names = shortNames(view.people);
  const set = (id: string, roles: string[]) => store.editPerson(id, { roles }).catch((e: Error) => toast({ text: errorText(t, e.message) }));
  return (
    <section class="pv-cast" aria-labelledby="cast">
      <h2 id="cast" class="pv-h2">
        {t.scCast}
      </h2>
      <p class="pv-hint">{view.people.length ? `${t.scCastText} ${t.scShared}` : t.scNoPeople}</p>
      <ul>
        {view.doc.characters.map((c) => {
          const players = playersOf(view.people, c.id);
          const others = view.people.filter((p) => !p.roles.includes(c.id));
          return (
            <li key={c.id}>
              <span class="pv-cast__c">{c.name}</span>
              <span class="pv-cast__p">
                {players.map((p) => (
                  <span key={p.id} class="pv-chip">
                    {names.get(p.id)}
                    <button type="button" aria-label={t.scUnassign(p.name, c.name)} title={t.scUnassign(p.name, c.name)} onClick={() => void set(p.id, p.roles.filter((r) => r !== c.id))}>
                      <Icon name="no" size={13} weight={2.4} />
                    </button>
                  </span>
                ))}
                {others.length > 0 ? (
                  <select
                    class={`pv-assign ${players.length ? "" : "is-empty"}`}
                    aria-label={`${c.name}: ${t.scAssign}`}
                    value=""
                    onChange={(e) => {
                      const p = view.people.find((x) => x.id === e.currentTarget.value);
                      e.currentTarget.value = "";
                      if (p) void set(p.id, [...p.roles, c.id]);
                    }}
                  >
                    <option value="">{players.length ? "+" : t.scAssign}</option>
                    {others.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  !players.length && <span class="pv-hint">{t.scNobody}</span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function AddCharacters({ t, view, store, onClose }: TabProps & { onClose: () => void }) {
  const [text, setText] = useState("");
  const have = new Set(view.doc.characters.map((c) => c.name.toLowerCase()));
  const names = [...new Map(text.split(/[\n,;]+/).map((n) => n.replace(/\s+/g, " ").trim().slice(0, LIMITS.characterName)).filter((n) => n && !have.has(n.toLowerCase())).map((n) => [n.toLowerCase(), n])).values()].slice(0, LIMITS.characters - view.doc.characters.length);
  return (
    <Dialog
      t={t}
      title={t.scAddChars}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button
            look="dark"
            disabled={!names.length}
            onClick={() => {
              const fresh = names.map((name): Character => ({ id: newId(), name, bardoId: "" }));
              store.change((d) => ({ ...d, characters: [...d.characters, ...fresh] }));
              onClose();
            }}
          >
            {names.length > 1 ? `${t.add} (${names.length})` : t.add}
          </Button>
        </>
      }
    >
      <Field label={t.scAddChars} hint={t.scAddCharsHint}>
        {(id, by) => <textarea id={id} aria-describedby={by} data-focus class="pv-input" rows={7} value={text} placeholder={t.scAddCharsPh} onInput={(e) => setText(e.currentTarget.value)} />}
      </Field>
    </Dialog>
  );
}

function SceneDialog({ t, view, store, toast, scene, onClose }: TabProps & { scene: Scene | null; onClose: () => void }) {
  const { scenes, characters } = view.doc;
  const last = scenes.at(-1);
  const word = view.doc.lang === "it" ? "Scena" : "Scene";
  const [s, set] = useState<Scene>(() => scene ?? { id: newId(), name: `${word} ${scenes.length + 1}`, act: last?.act ?? "", needed: [], welcome: [], minutes: SCENE_MINUTES, times: 1, bardoId: "" });
  const index = scenes.findIndex((x) => x.id === s.id);
  const ok = s.name.trim() !== "" && s.minutes >= 5 && s.minutes <= 600 && s.times >= 1 && s.times <= 20;
  const save = () => {
    if (!ok) return;
    const clean = { ...s, name: s.name.trim(), act: s.act.trim() };
    store.change((d) => ({ ...d, scenes: d.scenes.some((x) => x.id === s.id) ? d.scenes.map((x) => (x.id === s.id ? clean : x)) : [...d.scenes, clean] }));
    onClose();
  };
  const shift = (by: number) =>
    store.change((d) => {
      const list = [...d.scenes];
      const i = list.findIndex((x) => x.id === s.id);
      if (i < 0 || i + by < 0 || i + by >= list.length) return d;
      [list[i], list[i + by]] = [list[i + by], list[i]];
      return { ...d, scenes: list };
    });
  const remove = () => {
    const plan = view.doc.plan.filter((x) => x.sceneId === s.id);
    const old = scenes[index];
    store.change((d) => ({ ...d, scenes: d.scenes.filter((x) => x.id !== s.id), plan: d.plan.filter((x) => x.sceneId !== s.id) }));
    toast({ text: t.scRemovedScene, undo: () => store.change((d) => (d.scenes.some((x) => x.id === s.id) ? d : { ...d, scenes: d.scenes.toSpliced(index, 0, old), plan: [...d.plan, ...plan] })) });
    onClose();
  };
  return (
    <Dialog
      t={t}
      title={scene ? t.scEditScene : t.scAddScene}
      onClose={onClose}
      footer={
        <>
          {scene && (
            <span class="pv-foot__left">
              <IconButton icon="trash" label={t.remove} onClick={remove} />
              <IconButton icon="up" label={t.scUp} disabled={index <= 0} onClick={() => shift(-1)} />
              <IconButton icon="down" label={t.scDown} disabled={index >= scenes.length - 1} onClick={() => shift(1)} />
            </span>
          )}
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button look="dark" disabled={!ok} onClick={save}>
            {scene ? t.save : t.add}
          </Button>
        </>
      }
    >
      <Field label={t.scName}>{(id) => <input id={id} data-focus class="pv-input" maxLength={LIMITS.sceneName} value={s.name} placeholder={t.scNamePh} onFocus={(e) => !scene && e.currentTarget.select()} onInput={(e) => set({ ...s, name: e.currentTarget.value })} onKeyDown={onEnter(save)} />}</Field>
      <div class="pv-three">
        <Field label={t.scAct}>{(id) => <input id={id} class="pv-input" maxLength={LIMITS.act} value={s.act} placeholder={t.scActPh} onInput={(e) => set({ ...s, act: e.currentTarget.value })} />}</Field>
        <Field label={t.scMinutes}>{(id) => <input id={id} type="number" class="pv-input" min={5} max={600} step={5} value={s.minutes} onInput={(e) => set({ ...s, minutes: Math.round(e.currentTarget.valueAsNumber || 0) })} />}</Field>
        <Field label={t.scTimes}>{(id) => <input id={id} type="number" class="pv-input" min={1} max={20} value={s.times} onInput={(e) => set({ ...s, times: Math.round(e.currentTarget.valueAsNumber || 0) })} />}</Field>
      </div>
      {characters.length > 0 && (
        <fieldset class="pv-pick">
          <legend class="pv-label">{t.scWho}</legend>
          {characters.map((c) => {
            const on = s.needed.includes(c.id) || s.welcome.includes(c.id);
            return (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => set(on ? { ...s, needed: s.needed.filter((x) => x !== c.id), welcome: s.welcome.filter((x) => x !== c.id) } : { ...s, needed: [...s.needed, c.id] })}
                />
                <span>{c.name}</span>
              </label>
            );
          })}
        </fieldset>
      )}
    </Dialog>
  );
}

function CharacterDialog({ t, view, store, toast, character, onClose }: TabProps & { character: Character; onClose: () => void }) {
  const [name, setName] = useState(character.name);
  const save = () => {
    if (!name.trim()) return;
    store.change((d) => ({ ...d, characters: d.characters.map((c) => (c.id === character.id ? { ...c, name: name.trim() } : c)) }));
    onClose();
  };
  const remove = () => {
    const before = { characters: view.doc.characters, scenes: view.doc.scenes };
    store.change((d) => dropCharacter(d, character.id));
    toast({ text: t.scRemovedChar, undo: () => store.change((d) => ({ ...d, ...before })) });
    onClose();
  };
  return (
    <Dialog
      t={t}
      title={t.scEditChar}
      onClose={onClose}
      footer={
        <>
          <span class="pv-foot__left">
            <IconButton icon="trash" label={t.remove} onClick={remove} />
          </span>
          <Button onClick={onClose}>{t.cancel}</Button>
          <Button look="dark" disabled={!name.trim()} onClick={save}>
            {t.save}
          </Button>
        </>
      }
    >
      <Field label={t.scName}>{(id) => <input id={id} data-focus class="pv-input" maxLength={LIMITS.characterName} value={name} onInput={(e) => setName(e.currentTarget.value)} onKeyDown={onEnter(save)} />}</Field>
    </Dialog>
  );
}
