// The example show of the guide of Diaframma.
const FILE = (name, more = {}) => ({ id: name, file: { path: `C:\\Spettacoli\\Antigone\\${name}`, name }, ...more });
/** The cue list of the guide. */
export const TRACKS = [
  FILE("Ingresso del coro.mp3"),
  FILE("Vento sulla pianura.wav"),
  FILE("Tamburi di guerra.wav"),
  FILE("Porta del palazzo.wav"),
  FILE("Temporale su Tebe.wav"),
  FILE("Lamento di Antigone.mp3"),
  FILE("Flauto dei saluti.mp3"),
];
export const cueList = (tracks, extra = {}) => JSON.stringify({ format: "diaframma.cuelist", formatVersion: 3, app: { name: "Diaframma", version: "0.4.0" }, ...extra, tracks });
/** The list with some tracks changed: `{ 2: { loopOn: true } }` changes track 2. */
export const withChanges = (changes, list = TRACKS) => list.map((t, i) => ({ ...t, ...changes[i + 1] }));
