import { useState } from "react";
import { basename, useT } from "@theatre-suite/core";
import { AppLogo, Button, Icon } from "@theatre-suite/ui";
import { isDemo } from "../lib/api";
import { createDoc, openDemo, openDocDialog, openRecent } from "../lib/files";
import { LOGO } from "../lib/version";
import { useSettings } from "../store/settings";

/** No show open: "Da dove vuoi iniziare?" — a new show, a .tvideo file, or one of the recent ones. */
export function StartScreen() {
  const t = useT();
  const [title, setTitle] = useState("");
  const recent = useSettings((s) => s.settings.recentFiles);
  return (
    <div className="vd-start">
      <div className="vd-start__inner">
        <header className="vd-start__head">
          <AppLogo accentPath={LOGO.accent} inkPath={LOGO.ink} label="Video" size={48} strokeWidth={LOGO.stroke(48)} />
          <div>
            <h1>{t("Where do you want to start?")}</h1>
            <p>{t("Everything that is projected in a show: images, videos, PowerPoint slides, titles and surtitles, in the order of the evening.")}</p>
          </div>
        </header>
        <div className="vd-start__cards">
          <section className="vd-startcard vd-startcard--main">
            <span className="vd-startcard__icon">
              <Icon name="fileAdd" size={20} />
            </span>
            <h2 className="vd-startcard__title">{t("New show")}</h2>
            <label className="ts-field">
              <span className="ts-label">{t("Title of the show")}</span>
              <input
                className="ts-input"
                value={title}
                maxLength={200}
                placeholder={t("For example: La locandiera")}
                onChange={(e) => setTitle(e.currentTarget.value)}
                onKeyDown={(e) => e.key === "Enter" && createDoc(title)}
              />
              <span className="ts-field__hint">{t("Images, videos and slides come after, in Prepare.")}</span>
            </label>
            <div className="vd-startcard__foot">
              <Button variant="primary" icon="check" onClick={() => createDoc(title)}>
                {t("Create the show")}
              </Button>
            </div>
          </section>
          <div className="vd-start__col">
            <button type="button" className="vd-startcard vd-startcard--btn" onClick={() => void openDocDialog(t)}>
              <span className="vd-startcard__icon">
                <Icon name="folderOpen" size={20} />
              </span>
              <span className="vd-startcard__title">{t("Open a .tvideo file")}</span>
              <span className="vd-startcard__text">{t("A show saved before, on this computer or on a USB stick, or created by the Theatre Suite launcher.")}</span>
            </button>
            {isDemo ? (
              <button type="button" className="vd-startcard vd-startcard--btn" onClick={() => void openDemo()}>
                <span className="vd-startcard__icon">
                  <Icon name="sparkle" size={20} />
                </span>
                <span className="vd-startcard__title">{t("Open the demo show")}</span>
                <span className="vd-startcard__text">{t("La locandiera / Proiezioni: to look around without touching anything of yours.")}</span>
              </button>
            ) : null}
          </div>
        </div>
        <div className="vd-start__recent">
          <div className="ts-label">{t("Recent")}</div>
          {recent.length ? (
            <ul>
              {recent.slice(0, 5).map((p) => (
                <li key={p}>
                  <button type="button" className="vd-recent" title={p} onClick={() => void openRecent(t, p)}>
                    <Icon name="file" size={14} />
                    <span className="ts-ellipsis">{basename(p).replace(/\.tvideo$/i, "")}</span>
                    <span className="ts-muted ts-ellipsis vd-recent__path">{p}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="ts-muted vd-start__none">{t("The shows you open appear here.")}</p>
          )}
        </div>
      </div>
    </div>
  );
}
