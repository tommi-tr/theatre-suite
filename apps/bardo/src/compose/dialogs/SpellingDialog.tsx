import { useEffect, useRef, useState } from "react";
import { TextSelection } from "prosemirror-state";
import { useT } from "@theatre-suite/core";
import { Button, Dialog } from "@theatre-suite/ui";
import { checkNow, ignoreAll, replaceAll, replaceWord, spellErrors, type SpellError } from "../../editor/spell";
import { spellAvailable, spellSuggest } from "../../lib/api";
import { getData } from "../../model/defaults";
import { SCRIPT_LANGS, scriptLang } from "../../model/language";
import { useSettings } from "../../store/settings";
import { useUi } from "../../store/ui";
import { addToDictionary } from "../spelling";
import { useScript } from "./common";

const fold = (w: string) => w.replace(/[’‘]/g, "'").toLocaleLowerCase();

/**
 * "Check spelling" (F7), as in a word processor: one word at a time, from the
 * cursor to the end and then from the start, with corrections, Change,
 * Change all, Ignore, Ignore all and Add to dictionary.
 */
export function SpellingDialog() {
  const t = useT();
  const { view } = useScript();
  const enabled = useSettings((s) => s.settings.spellcheck);
  const [cur, setCur] = useState<SpellError | null>(null);
  const [state, setState] = useState<"checking" | "word" | "done" | "missing">("checking");
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [value, setValue] = useState("");
  const [changed, setChanged] = useState(0);
  const walk = useRef({ origin: 0, wrapped: false, added: new Set<string>() });

  const close = () => useUi.getState().closeDialog();

  /** The next mistake from `after`; past the end, from the start up to where we began. */
  const next = (after: number) => {
    if (!view) return;
    const w = walk.current;
    const data = getData(view.state.doc);
    const skip = new Set([...(data.spellIgnore ?? []), ...w.added].map(fold));
    const errs = spellErrors(view.state).filter((e) => !skip.has(fold(e.word)));
    let e = errs.find((x) => x.from >= after && (!w.wrapped || x.from < w.origin));
    if (!e && !w.wrapped) {
      w.wrapped = true;
      e = errs.find((x) => x.from < w.origin);
    }
    if (!e) {
      setCur(null);
      setState("done");
      return;
    }
    setCur(e);
    setState("word");
    setSuggestions(null);
    setValue("");
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, e.from, e.to)).scrollIntoView());
  };

  useEffect(() => {
    if (!view || !enabled || !spellAvailable()) return;
    let live = true;
    const sel = view.state.selection;
    // From the cursor to the end, then from the start up to the cursor; at the very start or end: the whole script once.
    const whole = sel.from <= 1 || sel.from >= view.state.doc.content.size - 2;
    const start = whole ? 0 : sel.from;
    walk.current = { origin: whole ? Number.MAX_SAFE_INTEGER : sel.from, wrapped: whole, added: new Set() };
    checkNow(view)
      .then(() => live && next(start))
      .catch(() => live && setState("missing"));
    return () => {
      live = false;
    };
    // Only when the window opens or spelling is turned on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, enabled]);

  useEffect(() => {
    if (!view || !cur) return;
    let live = true;
    spellSuggest(scriptLang(getData(view.state.doc)), cur.word)
      .then((s) => {
        if (!live) return;
        setSuggestions(s);
        setValue((v) => v || s[0] || cur.word);
      })
      .catch(() => live && setSuggestions([]));
    return () => {
      live = false;
    };
  }, [view, cur?.from, cur?.word]);

  if (!view) return null;
  const data = getData(view.state.doc);
  const langName = SCRIPT_LANGS.find((l) => l.value === scriptLang(data))?.label ?? "";

  const doChange = () => {
    if (!cur || !value.trim() || value === cur.word) return next(cur ? cur.to : 0);
    replaceWord(view, cur, value);
    setChanged((n) => n + 1);
    next(cur.from + value.length);
  };
  const doChangeAll = () => {
    if (!cur || !value.trim() || value === cur.word) return;
    const n = replaceAll(view, cur.word, value);
    setChanged((c) => c + n);
    walk.current.added.add(cur.word);
    next(cur.from + value.length);
  };
  const doIgnore = () => cur && next(cur.to);
  const doIgnoreAll = () => {
    if (!cur) return;
    ignoreAll(view, cur.word);
    walk.current.added.add(cur.word);
    next(cur.to);
  };
  const doAdd = () => {
    if (!cur) return;
    addToDictionary(cur.word);
    walk.current.added.add(cur.word);
    next(cur.to);
  };

  // The sentence around the word, with the word highlighted.
  let context: { before: string; word: string; after: string } | null = null;
  if (cur && cur.to <= view.state.doc.content.size) {
    const $p = view.state.doc.resolve(cur.from);
    const text = $p.parent.textContent;
    const off = $p.parentOffset;
    const end = off + (cur.to - cur.from);
    const from = Math.max(0, off - 90);
    context = { before: (from > 0 ? "…" : "") + text.slice(from, off), word: text.slice(off, end), after: text.slice(end, end + 90) + (end + 90 < text.length ? "…" : "") };
  }

  let body;
  if (!spellAvailable()) {
    body = <p className="bd-help">{t("Spelling works in the Bardo app on the computer.")}</p>;
  } else if (!enabled) {
    body = (
      <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
        <p className="bd-help">{t("Spelling is turned off.")}</p>
        <Button variant="primary" icon="spell" onClick={() => useSettings.getState().update({ spellcheck: true })}>
          {t("Turn spelling on")}
        </Button>
      </div>
    );
  } else if (state === "checking") {
    body = <p className="bd-help">{t("Checking the script…")}</p>;
  } else if (state === "missing") {
    body = <p className="bd-help">{t("The spelling dictionary cannot be read. Installing Bardo again puts it back.")}</p>;
  } else if (state === "done" || !cur) {
    body = (
      <div className="bd-spell-done">
        <p style={{ margin: 0, fontWeight: 600 }}>{t("Spelling check complete.")}</p>
        <p className="bd-help">{changed ? t("Words corrected: {n}.", { n: changed }) : t("No more words to look at.")}</p>
      </div>
    );
  } else {
    body = (
      <div className="bd-spell">
        <div className="bd-flabel">{t("Not in the dictionary")}</div>
        <div className="bd-spell__context">
          {context?.before}
          <span className="bd-spell__word">{context?.word ?? cur.word}</span>
          {context?.after}
        </div>
        <div className="bd-flabel" style={{ marginTop: 12 }}>
          {t("Change to")}
        </div>
        <input className="ts-input" style={{ width: "100%" }} value={value} onChange={(e) => setValue(e.currentTarget.value)} onKeyDown={(e) => e.key === "Enter" && doChange()} aria-label={t("Change to")} />
        <div className="bd-flabel" style={{ marginTop: 12 }}>
          {t("Suggestions")}
        </div>
        <div className="bd-spell__list" role="listbox" aria-label={t("Suggestions")}>
          {suggestions === null ? (
            <div className="bd-help" style={{ padding: 8 }}>
              {t("Looking for corrections…")}
            </div>
          ) : suggestions.length ? (
            suggestions.map((s) => (
              <button key={s} type="button" role="option" aria-selected={s === value} className="bd-spell__opt" onClick={() => setValue(s)} onDoubleClick={() => { setValue(s); replaceWord(view, cur, s); setChanged((n) => n + 1); next(cur.from + s.length); }}>
                {s}
              </button>
            ))
          ) : (
            <div className="bd-help" style={{ padding: 8 }}>
              {t("No suggestions")}
            </div>
          )}
        </div>
        <div className="bd-help" style={{ marginTop: 8 }}>
          {t("Dictionary: {lang}. The language is chosen in Settings → Language of this script.", { lang: langName })}
        </div>
      </div>
    );
  }

  const working = enabled && spellAvailable() && state === "word" && !!cur;
  return (
    <Dialog
      title={t("Check spelling")}
      icon="spell"
      description={t("Words the dictionary does not know, one at a time. Names of characters and marked words are not checked.")}
      onClose={close}
      width={640}
      footer={
        <>
          <Button icon="book" onClick={() => useUi.getState().openDialog("settings", undefined, "dictionary")}>
            {t("Personal dictionary…")}
          </Button>
          <span className="ts-spacer" />
          <Button variant={working ? "tool" : "primary"} onClick={close}>
            {working ? t("Close") : t("Done")}
          </Button>
        </>
      }
    >
      <div style={{ display: "flex", gap: 16, alignItems: "stretch" }}>
        <div style={{ flex: 1, minWidth: 0 }}>{body}</div>
        {working ? (
          <div className="bd-spell__buttons">
            <Button onClick={doIgnore}>{t("Ignore once")}</Button>
            <Button onClick={doIgnoreAll}>{t("Ignore all")}</Button>
            <Button onClick={doAdd}>{t("Add to dictionary")}</Button>
            <div style={{ height: 10 }} />
            <Button variant="primary" onClick={doChange} disabled={!value.trim()}>
              {t("Change")}
            </Button>
            <Button onClick={doChangeAll} disabled={!value.trim() || value === cur?.word}>
              {t("Change all")}
            </Button>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
