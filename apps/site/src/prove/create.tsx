import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { dayLabel, todayKey, type Lang } from "@theatre-suite/rehearsals";
import { emptyDoc, LIMITS } from "../lib/prove/model";
import { api, pageUrl, type ApiProblem } from "./client";
import { forget, remember, remembered, sidOf, type Remembered } from "./memory";
import { strings } from "./strings";
import { Button, Care, errorText, Field, IconButton } from "./ui";

/** The form that opens a new session, and the sessions this device knows. */
function Create({ lang }: { lang: Lang }) {
  const t = strings(lang);
  const today = todayKey();
  const [active, setActive] = useState<boolean | null>(null);
  const [title, setTitle] = useState("");
  const [organiser, setOrganiser] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mine, setMine] = useState<Remembered[]>(() => remembered(today));

  useEffect(() => {
    api<{ active: boolean }>("status")
      .then((r) => setActive(r.active))
      .catch(() => setActive(true)); // Offline for a moment: the form will say it when it is sent.
  }, []);

  const send = async (e: Event) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ token: string }>("sessions", "POST", "", { doc: { ...emptyDoc(lang), title, organiser, note } });
      remember({ sid: sidOf(r.token), role: "organiser", token: r.token, title: title.trim(), name: "", expires: "", kept: false });
      location.href = pageUrl("organizza", r.token, lang);
    } catch (e) {
      setError((e as ApiProblem).code === "inactive" ? "" : errorText(t, (e as ApiProblem).code));
      if ((e as ApiProblem).code === "inactive") setActive(false);
      setBusy(false);
    }
  };

  return (
    <div class="pv-create">
      {active === false ? (
        <div class="pv-ticket pv-ticket--off" role="status">
          <h2>{t.inactiveTitle}</h2>
          <p>{t.inactiveText}</p>
        </div>
      ) : (
        <form class="pv-ticket" onSubmit={send}>
          <Field label={t.cTitle}>{(id) => <input id={id} class="pv-input" required maxLength={LIMITS.title} value={title} placeholder={t.cTitlePh} autocomplete="off" onInput={(e) => setTitle(e.currentTarget.value)} />}</Field>
          <Field label={t.cYou}>{(id) => <input id={id} class="pv-input" required maxLength={LIMITS.organiser} value={organiser} placeholder={t.cYouPh} autocomplete="given-name" onInput={(e) => setOrganiser(e.currentTarget.value)} />}</Field>
          <Field label={`${t.cNote} (${t.optional})`}>{(id) => <textarea id={id} class="pv-input" rows={2} maxLength={LIMITS.note} value={note} placeholder={t.cNotePh} onInput={(e) => setNote(e.currentTarget.value)} />}</Field>
          <Care t={t} />
          {error && (
            <p class="pv-error" role="alert">
              {error}
            </p>
          )}
          <Button type="submit" look="dark" disabled={busy || active === null} class="pv-wide">
            {busy ? t.cWorking : t.cGo}
          </Button>
          <p class="pv-hint">{t.cNoAccount}</p>
        </form>
      )}
      {mine.length > 0 && (
        <section class="pv-mine" aria-labelledby="mine">
          <h2 id="mine" class="pv-label">
            {t.mineTitle}
          </h2>
          <ul>
            {mine.map((r) => (
              <li key={r.sid + r.role}>
                <a href={pageUrl(r.role === "organiser" ? "organizza" : "rispondi", r.token, lang)}>
                  <span class="pv-mine__t">{r.title}</span>
                  <span class="pv-hint">
                    {r.role === "organiser" ? t.mineOrganiser : `${t.mineActor}: ${r.name}`}
                    {r.expires && ` · ${t.tExpires(dayLabel(r.expires, lang)).replace(/\.$/, "")}`}
                  </span>
                </a>
                <IconButton
                  icon="no"
                  label={`${t.mineForget}: ${r.title}. ${t.mineForgetHint}`}
                  onClick={() => {
                    forget(r.sid, r.role);
                    setMine(remembered(today));
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

export function mount(el: HTMLElement, lang: Lang): void {
  el.replaceChildren();
  render(<Create lang={lang} />, el);
}
