import type { Dict } from "@theatre-suite/core";

/** The texts that change on a Mac: what is written for Windows → on a Mac, in English and in Italian. */
const TEXTS: [windows: string, en: string, it: string][] = [
  ["Windows default output", "Output chosen in macOS", "Uscita scelta in macOS"],
  ["Windows default", "Chosen in macOS", "Scelta in macOS"],
  [
    "The first time, Windows asks to allow Diaframma on private networks: answer Allow.",
    "The first time, macOS asks whether Diaframma may find devices on the local network: answer Allow.",
    "La prima volta macOS chiede se Diaframma può trovare dispositivi sulla rete locale: rispondi Consenti.",
  ],
  ["Browser · last tab only", "Browser · volume and output only", "Browser · solo volume e uscita"],
  ["VLC · its own keyboard shortcuts", "Media player", "Lettore multimediale"],
  ["This program has no volume of its own in Windows yet: start it playing first.", "The volume of each program needs macOS 14.2 or later.", "Per il volume di ogni programma serve macOS 14.2 o successivo."],
  ["Output per program not available on this Windows", "Volume and output of each program: macOS 14.2 or later", "Volume e uscita per programma: da macOS 14.2 in poi"],
  [
    "Choosing the output of each program is not available on this version of Windows.",
    "Choosing the output of each program needs macOS 14.2 or later.",
    "Per scegliere l'uscita di ogni programma serve macOS 14.2 o successivo.",
  ],
  [
    "Of the other programs you can change output and volume; the speed only in some browsers and players. Windows does not let a program equalize the others: for that, open the file in Diaframma.",
    "Of the other programs you can change output and volume: the first time macOS asks for the permission. Play, pause and titles work with Spotify, Music, VLC and QuickTime Player. To change speed or equalizer, open the file in Diaframma.",
    "Degli altri programmi puoi cambiare uscita e volume: la prima volta macOS chiede il permesso. Play, pausa e titoli funzionano con Spotify, Musica, VLC e QuickTime Player. Per velocità ed equalizzatore, apri il file in Diaframma.",
  ],
];

const mac = (n: 1 | 2): Dict => Object.fromEntries(TEXTS.map((x) => [`${x[0]}@mac`, x[n]]));

export const enMac: Dict = mac(1);

export const itMac: Dict = {
  ...mac(2),
  // What the native side answers (src-tauri/src/rehearsal/mac).
  "This player is no longer open": "Questo lettore non è più aperto",
  "This program cannot be controlled, only its volume and output": "Questo programma non si può comandare: solo volume e uscita",
  "Choosing the volume and output of each program needs macOS 14.2 or later": "Per scegliere volume e uscita di ogni programma serve macOS 14.2 o successivo",
  "macOS is waiting for your answer: allow Diaframma, then try again": "macOS aspetta la tua risposta: consenti Diaframma, poi riprova",
  "This player did not answer": "Questo lettore non ha risposto",
  "This player has nothing open to play": "Questo lettore non ha niente di aperto da suonare",
  "Unknown command": "Comando sconosciuto",
  "macOS does not let Diaframma control this player. Open System Settings → Privacy & Security → Automation, allow it under Diaframma, then try again.":
    "macOS non permette a Diaframma di comandare questo lettore. Apri Impostazioni di Sistema → Privacy e sicurezza → Automazione, consentilo sotto Diaframma, poi riprova.",
  "macOS does not let Diaframma change this program. Open System Settings → Privacy & Security → Screen & System Audio Recording, allow Diaframma, then try again.":
    "macOS non permette a Diaframma di cambiare questo programma. Apri Impostazioni di Sistema → Privacy e sicurezza → Registrazione schermo e audio di sistema, consenti Diaframma, poi riprova.",
  "macOS asks whether Diaframma may record the sound of the other programs: answer Allow. It is needed to change their volume and output; nothing is kept.":
    "macOS chiede se Diaframma può registrare l'audio degli altri programmi: rispondi Consenti. Serve per cambiarne volume e uscita; non viene salvato niente.",
  "The sound of this program does not reach Diaframma, so it was left as it is. Check System Settings → Privacy & Security → Screen & System Audio Recording.":
    "Il suono di questo programma non arriva a Diaframma, quindi è rimasto com'era. Controlla Impostazioni di Sistema → Privacy e sicurezza → Registrazione schermo e audio di sistema.",
  "The sound of this program stopped passing through Diaframma: it is back to normal.": "Il suono di questo programma non passava più da Diaframma: è tornato normale.",
  "This output is not ready": "Questa uscita non è pronta",
  "This output did not answer": "Questa uscita non ha risposto",
  "This output has no channels": "Questa uscita non ha canali",
  "This output did not start": "Questa uscita non è partita",
  "macOS did not let Diaframma take the sound of this program": "macOS non ha dato a Diaframma il suono di questo programma",
  "macOS did not open this output for the program": "macOS non ha aperto questa uscita per il programma",
};
