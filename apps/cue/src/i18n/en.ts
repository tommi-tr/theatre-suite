import type { Dict } from "@theatre-suite/core";

/**
 * English needs no dictionary (keys are the English texts), except for keys that carry a context to tell two
 * meanings apart: "Show (mode)" is the name of the mode (it stays "Show" in Italian too), while "Show" alone
 * would be the verb ("Mostra"). "Open (state)" is a screen that is open, "Open" the button.
 */
export const en: Dict = {
  "Show (mode)": "Show",
  "Open (state)": "Open",

  "The first time, Windows will ask whether Cue may use the network. Choose Private networks and press Allow. Cue does not change the firewall by itself, and talks only to the paired computer.@mac":
    "The first time, the Mac will ask whether Cue may find devices on the local network: press Allow. Cue talks only to the paired computer.",
  "Windows will ask for permission@mac": "The Mac will ask for permission",
  "The sound card the Diaframma tracks play on. The system default is the one chosen in Windows.@mac":
    "The sound output the Diaframma tracks play on. The system default is the one chosen in System Settings → Sound.",
  "Windows: Do not disturb on@mac": "Mac: a Focus is on (no notifications)",
  "Windows: power cable plugged in, no sleep@mac": "Mac: power cable plugged in",
  "Windows: updates paused@mac": "Mac: automatic updates off for tonight",
};
