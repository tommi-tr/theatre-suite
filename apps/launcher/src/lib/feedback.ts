import type { AppsView } from "./types";

/**
 * Where feedback goes: **the only place to change** to send it elsewhere (for example a page of the site, when the
 * repository becomes private). Nothing is sent by the launcher itself: the page opens with the text already written
 * and the person decides whether to send it.
 */
export const FEEDBACK = {
  /** The page to open, with the text already in it. */
  url: (subject: string, body: string) => `https://github.com/tommi-tr/theatre-suite/issues/new?title=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  /** Longer addresses are refused by the page: the person is told to copy the text instead. */
  maxUrl: 7500,
  /** Button and explanation (English; translated in the dictionary). */
  action: "Write it on GitHub",
  note: "Nothing is sent from here: the GitHub page opens with the text ready, and you decide whether to send it (you need a GitHub account). There the message is public: don't write passwords or private data.",
};

export type FeedbackKind = "idea" | "problem" | "question";

/** What the person sends along with the message, in plain words, so they can read it before sending. */
export function techInfo(apps: AppsView | null, info: { version: string; os: string }): string {
  const list = (apps?.apps ?? []).filter((a) => a.installed).map((a) => `${a.name} ${a.version ?? "?"}`);
  return [`Theatre Suite ${info.version} · ${info.os}`, ...(list.length ? [list.join(" · ")] : [])].join("\n");
}

export function feedbackSubject(kindLabel: string, aboutLabel: string): string {
  return `[Theatre Suite] ${kindLabel} · ${aboutLabel}`;
}

export function feedbackBody(message: string, tech: string | null): string {
  return tech ? `${message.trim()}\n\n---\n${tech}` : message.trim();
}
