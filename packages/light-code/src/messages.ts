import type { Message } from "./compile";
import type { Lang } from "./library";

/** What to say about a mistake, in plain words. `{name}` is replaced. */
const TEXT: Record<string, { en: string; it: string }> = {
  unfinished: { en: "The line is not finished: something is missing at the end.", it: "La riga non è finita: alla fine manca qualcosa." },
  unexpected: { en: "“{text}” does not belong here. Check the brackets and the commas.", it: "Qui “{text}” non ci va. Controlla parentesi e virgole." },
  badSign: { en: "I do not know the sign “{text}”.", it: "Non conosco il segno “{text}”." },
  badColor: { en: "“{text}” is not a colour. Colours are written like #ff8000 (comments start with //).", it: "“{text}” non è un colore. I colori si scrivono come #ff8000 (i commenti cominciano con //)." },
  badUnit: { en: "I do not understand “{text}”. A number can be followed by s, ms, min, %, bpm or hz.", it: "Non capisco “{text}”. Dopo un numero si può scrivere s, ms, min, %, bpm o hz." },
  openString: { en: "A closing quotation mark is missing.", it: "Mancano le virgolette di chiusura." },
  missingClose: { en: "A closing “{text}” is missing.", it: "Manca “{text}” alla fine." },
  startTarget: { en: "A line starts with what to control: light(1), group(\"Front\"), dmx(1-16) or all. Or with a name, then =.", it: "Una riga comincia con ciò che vuoi comandare: light(1), group(\"Fronte\"), dmx(1-16) oppure all. O con un nome, poi =." },
  noEquals: { en: "The = is missing: what to control on the left, what it does on the right.", it: "Manca il segno =: a sinistra ciò che comandi, a destra che cosa fa." },
  emptyTarget: { en: "Write which ones between the brackets, for example light(1-4).", it: "Scrivi quali tra le parentesi, per esempio light(1-4)." },
  decimalComma: { en: "For decimals use the point: {text}. The comma separates the characteristics.", it: "Per i decimali usa il punto: {text}. La virgola separa le caratteristiche." },
  nameArgs: { en: "After a characteristic with its name (speed=…) the next ones need their name too.", it: "Dopo una caratteristica con il nome (speed=…) anche le successive vogliono il nome." },
  reserved: { en: "“{name}” already means something. Choose another name.", it: "“{name}” ha già un significato. Scegli un altro nome." },
  itself: { en: "“{name}” refers to itself.", it: "“{name}” rimanda a sé stesso." },
  unknown: { en: "I do not know “{name}”.", it: "Non conosco “{name}”." },
  unknownNear: { en: "I do not know “{name}”. Did you mean {near}?", it: "Non conosco “{name}”. Volevi dire {near}?" },
  unknownPart: { en: "A light has no “.{part}”. You can write: {list}.", it: "Una luce non ha “.{part}”. Puoi scrivere: {list}." },
  noParam: { en: "{name} has no “{param}”. It accepts: {list}.", it: "{name} non ha “{param}”. Accetta: {list}." },
  tooMany: { en: "{name} accepts at most {n} values without a name.", it: "{name} accetta al massimo {n} valori senza nome." },
  missing: { en: "{name} needs “{param}”.", it: "A {name} manca “{param}”." },
  wantNumber: { en: "A number is needed here, not a colour.", it: "Qui serve un numero, non un colore." },
  wantOne: { en: "A single value is needed here, not a list.", it: "Qui serve un valore solo, non un elenco." },
  emptyList: { en: "The list is empty.", it: "L'elenco è vuoto." },
  textAlone: { en: "Text in quotation marks is only for the names of the lights, on the left of =.", it: "Il testo tra virgolette serve solo per i nomi delle luci, a sinistra di =." },
  listMath: { en: "A list cannot be added or multiplied. To go through it use cycle([…]) or gradient(x, […]).", it: "Un elenco non si può sommare né moltiplicare. Per scorrerlo usa cycle([…]) o gradient(x, […])." },
  listLight: { en: "A light cannot take a whole list. To go through it use cycle([…]).", it: "Una luce non può prendere un elenco intero. Per scorrerlo usa cycle([…])." },
  targetInside: { en: "light, group, dmx and all go only on the left of =.", it: "light, group, dmx e all vanno solo a sinistra di =." },
  dmxName: { en: "dmx() wants channel numbers, for example dmx(1-16). For names use light(\"…\").", it: "dmx() vuole numeri di canale, per esempio dmx(1-16). Per i nomi usa light(\"…\")." },
  dmxRange: { en: "DMX channels go from 1 to 512.", it: "I canali DMX vanno da 1 a 512." },
  dmxPart: { en: "After dmx() no dot: each channel is already a single thing.", it: "Dopo dmx() niente punto: ogni canale è già una cosa sola." },
  tooHeavy: { en: "This code asks for too many calculations. Make it shorter.", it: "Questo codice chiede troppi calcoli. Accorcialo." },
  noControl: { en: "Here goes what you play it with: {list}. Several of them in square brackets.", it: "Qui ci va con che cosa la suoni: {list}. Più d'uno tra parentesi quadre." },
  roughHead: { en: "Not calibrated: {list}. On the real stage these moving heads may look somewhere else.", it: "Da tarare: {list}. Sul palco vero queste teste mobili possono guardare da un'altra parte." },
  noLightNumber: { en: "There is no light {n} in this show.", it: "In questo spettacolo non c'è la luce {n}." },
  noLightName: { en: "No light is called “{name}”.", it: "Nessuna luce si chiama “{name}”." },
  noLightNear: { en: "No light is called “{name}”. Did you mean “{near}”?", it: "Nessuna luce si chiama “{name}”. Volevi dire “{near}”?" },
  noGroup: { en: "No group is called “{name}”.", it: "Nessun gruppo si chiama “{name}”." },
  noGroupNear: { en: "No group is called “{name}”. Did you mean “{near}”?", it: "Nessun gruppo si chiama “{name}”. Volevi dire “{near}”?" },
  noAddress: { en: "Light {light} has no DMX address: nothing reaches it.", it: "La luce {light} non ha un indirizzo DMX: non le arriva niente." },
  noPart: { en: "Light {light} has no “{part}”.", it: "La luce {light} non ha “{part}”." },
  noLight: { en: "Light {light} makes no light: a colour does nothing there.", it: "{light} non fa luce: un colore lì non fa niente." },
  strobe: { en: "Strobe: tell the audience before the show, it can harm people with photosensitive epilepsy.", it: "Strobo: avvisa il pubblico prima dello spettacolo, può far male a chi soffre di epilessia fotosensibile." },
  stillWave: { en: "This number never changes, so neither does the light. For a wave write sin(period=4s), or sin(t).", it: "Questo numero non cambia mai, quindi nemmeno la luce. Per un'onda scrivi sin(period=4s), oppure sin(t)." },
  alwaysDark: { en: "With this line the lights stay off.", it: "Con questa riga le luci restano spente." },
  belowZero: { en: "It often goes below zero, and there the light is off. sin(t) goes from −1 to 1: use sin(period=4s), or 0.5 + 0.5 * sin(t).", it: "Va spesso sotto zero, e lì la luce è spenta. sin(t) va da −1 a 1: usa sin(period=4s), oppure 0.5 + 0.5 * sin(t)." },
};

export const MESSAGE_CODES = Object.keys(TEXT);

export function messageText(m: Pick<Message, "code" | "params">, lang: Lang): string {
  const text = TEXT[m.code]?.[lang] ?? m.code;
  return text.replace(/\{(\w+)\}/g, (_, k: string) => String(m.params?.[k] ?? ""));
}
