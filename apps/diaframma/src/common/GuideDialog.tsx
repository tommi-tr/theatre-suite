import { useT } from "@theatre-suite/core";
import { Button, Dialog, Kbd } from "@theatre-suite/ui";
import { modText } from "../lib/keys";

const SHOW_KEYS: Array<[string, string]> = [
  ["Space", "GO: starts the attention track"],
  ["1 … 99 + Enter", "Puts that track in attention"],
  ["↑ ↓", "Moves the attention"],
  ["M", "Puts a marker at the play position of the track on air"],
];

const CONSOLE_KEYS: Array<[string, string]> = [
  ["A B C D", "Play or pause that deck (with Shift: back to the start)"],
  ["1 2 3 4", "Choose the deck the other keys act on"],
  ["Space", "Play or pause the chosen deck"],
  ["↑ ↓ + Enter", "Choose a track of the list and load it on the free deck"],
  ["← →", "Move the crossfader (with Shift: finely)"],
  ["X", "Automatic crossfade; again: stops where it is"],
  ["F", "Fade in (with Shift: fade out)"],
  ["L", "Repeats the last seconds; again: goes on"],
  ["I  O", "Start and end of a loop, at the play position"],
  [",  .", "5 seconds back, 5 seconds forward"],
  ["−  +  0", "Slower, faster, normal speed"],
  ["H", "Pre-listen in the headphones"],
];

const REHEARSAL_KEYS: Array<[string, string]> = [
  ["T", "Plays the ticked files together, or pauses them"],
  ["Shift P", "Pauses the other programs"],
];

const ALL_KEYS: Array<[string, string]> = [
  ["P", "Pause all / resume all"],
  ["Esc", "Stop all with a quick fade"],
  ["Esc Esc", "Stop all at once"],
  [modText("L"), "Locks or unlocks the cue list"],
  [modText("S"), "Save"],
  [modText("O"), "Open a cue list"],
  [`${modText("Z")} / ${modText("Y")}`, "Undo / Redo"],
  ["F1", "This guide"],
];

function Keys({ title, keys }: { title: string; keys: Array<[string, string]> }) {
  const t = useT();
  return (
    <>
      <h4>{title}</h4>
      <table className="df-guide__keys">
        <tbody>
          {keys.map(([k, d]) => (
            <tr key={k}>
              <td>
                <Kbd>{k}</Kbd>
              </td>
              <td>{t(d)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function GuideDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Dialog
      title={t("Guide")}
      icon="book"
      onClose={onClose}
      width={640}
      description={t("Three modes: Show plays your cue list, Console mixes live on two or four decks, Rehearsal plays files and controls the other players of this computer.")}
      footer={
        <>
          <span className="ts-spacer" />
          <Button variant="primary" icon="check" onClick={onClose}>
            {t("Got it")}
          </Button>
        </>
      }
    >
      <div className="df-guide">
        <h3>{t("Show mode in four steps")}</h3>
        <ol>
          <li>{t("Drop audio files onto the list, or press Add track and Load.")}</li>
          <li>{t("For each track you can choose an Entry (Fade in), an Exit (Fade out, Crossfade or Next) and Loop. They are all optional.")}</li>
          <li>{t("Click a track, or type its number and Enter, to put it in attention (amber): it is the next to start.")}</li>
          <li>{t("Press Space for GO. The track on air turns green. Lock the list during the show.")}</li>
        </ol>
        <h3>{t("How GO works")}</h3>
        <p>{t("GO always starts the attention track, with its Entry if it has one. The track that was on air leaves with its own Exit: Fade out fades it, Crossfade crosses it with the new one, Next cuts it. A track without an Exit does what Settings says (a quick fade, by default). If the track on air has Crossfade or Next, the attention track starts by itself when it ends: the box turns green and says it starts by itself. Loop keeps a track repeating until the next GO. While everything is paused (P), GO resumes.")}</p>
        <h3>{t("Editing a track")}</h3>
        <p>{t("Open a track with the arrow on the left. Next to the equalizer, volume and pan press Edit: in the big window each group (start and end cut, volume curve, loop cut, pan) can be changed on its own, reset, ignored or hidden. Hidden or ignored, it keeps its settings.")}</p>
        <h3>{t("Equalizer")}</h3>
        <p>{t("The EQ button is on every track, on every deck of the Console and on every file of Rehearsal mode. Choose a ready-made sound (Phone, Old radio, Next room, Under water…) or drag the points of the curve; you can save your own sounds with a name.")}</p>
        <h3>{t("Console: mixing live")}</h3>
        <ol>
          <li>{t("The Console has the same cue list as Show mode. Drag a track onto a deck, or double-click it: it goes to the free deck. Nothing you do on a deck changes the cue list, unless you press Save to track.")}</li>
          <li>{t("Every deck has its own volume, speed, equalizer, loop and output. The crossfader in the middle goes from the decks on the left to those on the right; the two arrows do it by themselves, in the seconds you choose.")}</li>
          <li>{t("The fades have a shape: choose it, or bend it. While a fade runs its curve is drawn on the moving wave: drag its middle to bend it, its end to make it longer or to stop at another level. With the pencil you draw the volume of the whole track.")}</li>
          <li>{t("The headphones button lets you hear a deck on another output before the others do: choose that output in the mixer.")}</li>
        </ol>
        <h3>{t("Changing mode")}</h3>
        <p>{t("Changing mode never stops a sound. A green line says what the other modes are playing, with a button to fade it out; from the Console you can bring a track of the show onto a deck without a hole. Stop all and Pause all act on everything.")}</p>
        <h3>{t("Rehearsal mode")}</h3>
        <p>{t("Open several audio files at once: each has its own output, volume, speed and equalizer, and the ticked ones start together. They are still there the next time.")}</p>
        <p>{t("See the players open on this computer (Spotify, browser, media player…), pause or skip them, and choose where each one plays: in the Output list of the source, or by dragging its dot onto an output. LIVE is heard by everyone, PRE-LISTEN only by you.")}</p>
        <h3>{t("Phone and Chrome (optional)")}</h3>
        <p>{t("Phone: press the Phone button, turn it on and scan the QR code with a phone on the same Wi-Fi. It shows the same things as the computer. Chrome: download the extension from Settings → Connections and turn it on to control each tab separately. Both stay off until you turn them on.")}</p>
        <h3>{t("Is my cue list reliable?")}</h3>
        <p>{t("Settings → Test plays your cue list without sound, several times in a row and much faster, and tells you in plain words whether every GO does what you set up.")}</p>
        <h3>{t("Keyboard")}</h3>
        <Keys title={t("In every mode")} keys={ALL_KEYS} />
        <Keys title={t("Show")} keys={SHOW_KEYS} />
        <Keys title={t("Console")} keys={CONSOLE_KEYS} />
        <Keys title={t("Rehearsal")} keys={REHEARSAL_KEYS} />
        <h3>{t("Your files are safe")}</h3>
        <p>{t("Diaframma saves your work automatically every few seconds and restores it after a crash. Audio files are never changed: Diaframma only reads them.")}</p>
      </div>
    </Dialog>
  );
}
