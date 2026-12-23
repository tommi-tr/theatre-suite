import { useEffect, useState } from "react";
import { useT } from "@theatre-suite/core";
import { Button, Dialog, Segmented } from "@theatre-suite/ui";
import { api, openLink } from "../lib/api";
import { APPS } from "../lib/apps";
import { FEEDBACK, type FeedbackKind, feedbackBody, feedbackSubject, techInfo } from "../lib/feedback";
import { useStore } from "../state/store";
import { closeDialog } from "./closeDialog";

/** Nothing is sent from here: a page opens with the text ready (`FEEDBACK`), or the text is copied. */
export function FeedbackDialog() {
  const t = useT();
  const apps = useStore((s) => s.apps);
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [about, setAbout] = useState("suite");
  const [message, setMessage] = useState("");
  const [withInfo, setWithInfo] = useState(true);
  const [info, setInfo] = useState("");

  useEffect(() => {
    void api.appInfo().then((i) => setInfo(techInfo(apps, i))).catch(() => {});
  }, [apps]);

  const kindLabel = kind === "idea" ? t("Idea") : kind === "problem" ? t("Problem") : t("Question");
  const aboutLabel = about === "suite" ? t("Whole suite") : (APPS.find((a) => a.id === about)?.name ?? about);
  const subject = feedbackSubject(kindLabel, aboutLabel);
  const body = feedbackBody(message, withInfo && info ? info : null);
  const empty = message.trim().length === 0;
  const url = FEEDBACK.url(subject, body);
  const tooLong = url.length > FEEDBACK.maxUrl;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      useStore.getState().showToast(t("Text copied."));
    } catch {
      useStore.getState().showToast(t("The text could not be copied."), "error");
    }
  };

  return (
    <Dialog
      title={t("Send feedback")}
      icon="message"
      width={560}
      closeLabel={t("Close")}
      onClose={closeDialog}
      description={t("Your ideas and the problems you find help make the apps better. Write what you like: no technical words needed.")}
      footer={
        <>
          <span className="ts-spacer" />
          <Button onClick={closeDialog}>{t("Close")}</Button>
          <Button icon="copy" disabled={empty} onClick={() => void copy()}>{t("Copy the text")}</Button>
          <Button
            icon="link"
            variant="primary"
            disabled={empty || tooLong}
            title={tooLong ? t("The message is too long for the page: use “Copy the text”.") : undefined}
            onClick={() => void openLink(url).catch(() => useStore.getState().showToast(t("The page could not be opened: use “Copy the text”."), "error"))}
          >
            {t(FEEDBACK.action)}
          </Button>
        </>
      }
    >
      <div className="ln-form">
        <div className="ln-row">
          <span className="ln-field__label">{t("What is it?")}</span>
          <Segmented<FeedbackKind>
            ariaLabel={t("What is it?")}
            value={kind}
            onChange={setKind}
            options={[
              { value: "idea", label: t("Idea") },
              { value: "problem", label: t("Problem") },
              { value: "question", label: t("Question") },
            ]}
          />
        </div>
        <label className="ln-field">
          <span className="ln-field__label">{t("What is it about?")}</span>
          <select className="ts-select" value={about} onChange={(e) => setAbout(e.currentTarget.value)}>
            <option value="suite">{t("Whole suite")}</option>
            {APPS.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </label>
        <label className="ln-field">
          <span className="ln-field__label">{t("Your message")}</span>
          <textarea
            className="ts-input ln-textarea"
            rows={6}
            autoFocus
            value={message}
            placeholder={kind === "problem" ? t("What were you doing, what did you expect and what happened instead?") : t("Write here…")}
            onChange={(e) => setMessage(e.currentTarget.value)}
          />
        </label>
        <label className="ln-check">
          <input type="checkbox" checked={withInfo} onChange={(e) => setWithInfo(e.currentTarget.checked)} />
          <span>{t("Add the versions of the apps and of the system, so I can reproduce the problem")}</span>
        </label>
        {withInfo && info ? <pre className="ln-info">{info}</pre> : null}
        <p className="ln-privacy">
          {t(FEEDBACK.note)}
        </p>
      </div>
    </Dialog>
  );
}
