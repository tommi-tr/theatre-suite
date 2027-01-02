import { useMemo, useState } from "react";
import { useLang, useT } from "@theatre-suite/core";
import { Icon } from "@theatre-suite/ui";
import { GROUPS, LIBRARY, MANUAL, gives, paramLines, type Fn, type GroupId } from "@theatre-suite/light-code";
import { Rich } from "./Rich";

/** Every function by kind, to choose with a click. */
export function EffectsPanel({ chosen, onChoose }: { chosen: Fn | null; onChoose: (f: Fn) => void }) {
  const t = useT();
  const lang = useLang();
  const [find, setFind] = useState("");
  const list = useMemo(() => {
    const q = find.trim().toLowerCase();
    return q ? LIBRARY.filter((f) => [f.name, ...(f.aliases ?? []), f.en, f.it].some((x) => x.toLowerCase().includes(q))) : LIBRARY;
  }, [find]);
  return (
    <div className="gv-fx">
      <label className="gv-fx__find">
        <Icon name="search" size={14} />
        <input className="ts-input" value={find} placeholder={t("Look for an effect")} aria-label={t("Look for an effect")} onChange={(e) => setFind(e.currentTarget.value)} />
      </label>
      {(Object.keys(GROUPS) as GroupId[]).map((g) => {
        const of = list.filter((f) => f.group === g);
        return of.length ? (
          <section key={g} className="gv-fx__group">
            <h4>{GROUPS[g][lang]}</h4>
            <div>
              {of.map((f) => (
                <button type="button" key={f.name} aria-pressed={chosen === f} title={f[lang].replace(/[`*]/g, "")} onClick={() => onChoose(f)}>
                  {f.name}
                </button>
              ))}
            </div>
          </section>
        ) : null;
      })}
      {list.length ? null : <p className="gv-empty">{t("No effect with this name.")}</p>}
    </div>
  );
}

/** What a function does, what it can take, examples to click: under the code, for the function being written. */
export function FunctionCard({ f, onExample }: { f: Fn; onExample: (code: string) => void }) {
  const t = useT();
  const lang = useLang();
  return (
    <section className="gv-fx__card" aria-label={f.name}>
      <h4>
        <code>{f.name}()</code>
        <span className="ts-muted">{gives(f, lang)}</span>
      </h4>
      <p>
        <Rich text={f[lang]} />
      </p>
      {f.params.length ? (
        <dl>
          {paramLines(f, lang).map((p) => (
            <div key={p.name}>
              <dt>
                <code>{p.flag ? p.name : `${p.name}=${p.def ?? "…"}`}</code>
              </dt>
              <dd>
                <Rich text={p.text} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="gv-fx__examples">
        {f.examples.map((x) => (
          <button type="button" key={x} title={t("Write it in the code")} onClick={() => onExample(x)}>
            {x}
          </button>
        ))}
      </div>
    </section>
  );
}

/** The manual, the same as on the website, without leaving the code. */
export function ManualPanel({ onExample }: { onExample: (code: string) => void }) {
  const t = useT();
  const lang = useLang();
  return (
    <div className="gv-man">
      {MANUAL.map((s) => (
        <section key={s.id}>
          <h4>{s.title[lang]}</h4>
          {s.blocks.map((b, i) =>
            b.k === "p" ? (
              <p key={i}>
                <Rich text={b.text[lang]} />
              </p>
            ) : b.k === "code" ? (
              <button type="button" key={i} className="gv-man__code" title={t("Write it in the code")} onClick={() => onExample(b.code)}>
                <code>{b.code}</code>
                {b.see ? <span>{b.see[lang]}</span> : null}
              </button>
            ) : (
              <table key={i}>
                <thead>
                  <tr>
                    {b.head.map((h, k) => (
                      <th key={k}>{h[lang]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, k) => (
                    <tr key={k}>
                      {r.map((c, j) => (
                        <td key={j}>
                          <Rich text={typeof c === "string" ? c : c[lang]} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
