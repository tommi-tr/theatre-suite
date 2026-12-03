import { useSettings } from "../store/settings";

/** "Add to dictionary": the word is right in every script, from now on. */
export function addToDictionary(word: string) {
  const w = word.trim().replace(/[’‘]/g, "'");
  if (!w) return;
  const st = useSettings.getState();
  const list = st.settings.personalWords;
  if (list.some((x) => x.toLocaleLowerCase() === w.toLocaleLowerCase())) return;
  st.update({ personalWords: [...list, w].sort((a, b) => a.localeCompare(b)) });
}

/** Takes a word out of the personal dictionary. */
export function removeFromDictionary(word: string) {
  const st = useSettings.getState();
  st.update({ personalWords: st.settings.personalWords.filter((x) => x !== word) });
}
