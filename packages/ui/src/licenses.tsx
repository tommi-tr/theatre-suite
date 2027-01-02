import { useEffect, useState } from "react";
import { useLang, type Lang } from "@theatre-suite/core";
import { Button, Dialog } from "./components";

/** The same few words in every app, so they live here and not in six dictionaries. */
const TEXT = {
  en: { title: "Licences", intro: "This program also contains the work of other authors. These are their names and their licences.", done: "Done", close: "Close", loading: "One moment…", failed: "The list cannot be read. It is also in the folder of the program, in licenses/third-party.txt." },
  it: { title: "Licenze", intro: "Questo programma contiene anche lavori di altri autori. Qui ci sono i loro nomi e le loro licenze, in inglese.", done: "Fatto", close: "Chiudi", loading: "Un momento…", failed: "L'elenco non si riesce a leggere. È anche nella cartella del programma, in licenses/third-party.txt." },
};

/** The word for the button that opens the list: quiet, inside `SettingsFooter`. */
export const licensesWord = (lang: Lang): string => TEXT[lang].title;

/**
 * The list of the third-party parts. `load` gives the text written by tools/licenses/generate.mjs: it is inside the app,
 * so it works offline.
 */
export function LicensesDialog({ load, onClose }: { load: () => Promise<string>; onClose: () => void }) {
  const s = TEXT[useLang()];
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    load().then(
      (x) => on && setText(x),
      () => on && setText(s.failed),
    );
    return () => void (on = false);
    // Read once, when the window opens.
  }, []);
  return (
    <Dialog
      title={s.title}
      icon="file"
      description={s.intro}
      width={760}
      onClose={onClose}
      closeLabel={s.close}
      footer={
        <>
          <span className="ts-spacer" />
          <Button variant="primary" icon="check" onClick={onClose}>
            {s.done}
          </Button>
        </>
      }
    >
      <pre className="ts-licenses" tabIndex={0} aria-label={s.title}>
        {text ?? s.loading}
      </pre>
    </Dialog>
  );
}
