import { useEffect, useRef, useState } from "preact/hooks";
import { pageUrl } from "./client";
import type { Strings } from "./strings";
import { Button, CopyButton, download, fileName, Icon } from "./ui";

const escape = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The first thing after creating a session, and the only one until it is done: the organiser puts the
 * link somewhere safe. Nothing else can be used before, and the browser asks before leaving.
 */
export function Keep({ t, token, title, lang, onDone }: { t: Strings; token: string; title: string; lang: "it" | "en"; onDone: () => void }) {
  const [done, setDone] = useState<"" | "mail" | "file" | "copy">("");
  // Opening the email program counts as leaving for some browsers: that one is on purpose.
  const mailing = useRef(false);
  const url = pageUrl("organizza", token, lang);

  useEffect(() => {
    const leaving = (e: BeforeUnloadEvent) => {
      if (!mailing.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", leaving);
    return () => window.removeEventListener("beforeunload", leaving);
  }, []);

  const mail = `mailto:?subject=${encodeURIComponent(t.keepMailSubject(title))}&body=${encodeURIComponent(t.keepMailBody(title, url))}`;
  const file = () => {
    const page = `<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>${escape(title)}</title><meta http-equiv="refresh" content="0;url=${escape(url)}"><p><a href="${escape(url)}">${escape(t.keepMailSubject(title))}</a></p>\n`;
    download(`${fileName(t.keepFileName(title))}.html`, page, "text/html;charset=utf-8");
    setDone("file");
  };

  return (
    <section class="pv-keep" aria-labelledby="keep">
      <Icon name="key" size={30} />
      <h2 id="keep">{t.keepTitle}</h2>
      <p>{t.keepText}</p>
      <input class="pv-input mono" readOnly value={url} aria-label={t.yourLink} onFocus={(e) => e.currentTarget.select()} />
      <div class="pv-keep__ways">
        <a
          class="btn btn--line"
          href={mail}
          onClick={() => {
            mailing.current = true;
            setTimeout(() => (mailing.current = false), 1500);
            setDone("mail");
          }}
        >
          <Icon name="mail" />
          {t.keepMail}
        </a>
        <Button icon="file" onClick={file}>
          {t.keepFile}
        </Button>
        <CopyButton t={t} text={url} label={t.copyLink} look="line" onCopy={() => setDone("copy")} />
      </div>
      <p class="pv-keep__next" role="status">
        {done === "mail" ? t.keepAfterMail : done === "file" ? t.keepAfterFile : done === "copy" ? t.keepAfterCopy : t.keepFirst}
      </p>
      <Button look="dark" class="pv-wide" disabled={!done} onClick={onDone}>
        {t.keepDone}
      </Button>
    </section>
  );
}
