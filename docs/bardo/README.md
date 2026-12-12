# Bardo

Bardo writes theatre scripts. You write the text; Bardo lays out the pages
while you type, numbers acts and scenes, and keeps lists and indexes up to date.

## Three phases

- **Compose** – the page in the middle, the structure on the left, the
  sheets (Title, Characters, Cast and crew…) on the right of the page.
  A character's name at the start of a line + **Tab** makes a speech.
  A character has a full name (lists, tables) and a name in the speeches
  ("Hercule Poirot" / "Poirot"). Pasting a piece of a script recognises
  speeches, stage directions and scenes (`Ctrl+Shift+V` pastes plain text).
  Images go in from Insert → Image or by pasting them. Manual formatting →
  Line spacing sets the spacing of the selected paragraphs (usual values or
  any other), over the one of the format. Autocorrect (capital
  at the start of a sentence, common mistakes) can be turned off in Settings.
  Spelling as in Word: red wavy line, right click for corrections, "Ignore
  all" (kept in the script), "Add to dictionary" (personal dictionary, in
  Settings), `F7` checks the whole script word by word. Names of characters
  and marked words are never mistakes.
  `Ctrl+1…6` marks a word as character, prop, light, sound…
- **Format** – choose a model (top left: Classico, Contemporaneo, Leggio,
  Dattiloscritto, or yours). Any change makes it "Customised"; save it as a
  model to use it in every script. Click a part of the examples to change
  its style for the whole script. Fonts: Bardo's own or any installed on the
  computer. Scene numbering and word ("Scena settima", "Scena 7", "Scena VII",
  "Sc. 7"), printing of the scene title, layout of lists (inline or in
  columns), two-sided pages, i.e. mirrored margins and headers (ribbon "Pagina" → "Fronte-retro", or the "Pagina e margini" card):
  on even pages margins and header/footer fields swap. Turning mirrored
  margins on with equal margins widens the inner one by 5 mm, otherwise
  nothing would change on the page; a soft shadow marks the binding side.
- **Send** – PDF (exactly the pages on screen), Word, LibreOffice, text or a
  clean Bardo copy. A copy for an actor highlights or underlines the speeches
  of one or more characters (double roles), each in its own colour, and
  optionally their name in the stage directions; a copy for a department
  highlights its category. The version number is in the file name.
  After a PDF or a print, Bardo remembers a fingerprint of every page: next
  time "Only the pages that changed" prints just those, with their numbers.

## Files

- `.bardo` is JSON: the text, the script data and the earlier versions
  (compressed). Exports contain only the current text.
- Compatibility: every version opens files of every other version. New data
  is only added as optional fields; unknown fields are kept when saving;
  unknown blocks are opened as plain paragraphs. `formatVersion` stays 1 and
  a newer file opens with a notice instead of an error. Images are automatic
  blocks (`auto`, kind `image`), so older versions show them as an empty block.
- Autosave every ~2 s in Bardo's own data folder; after a crash the work
  comes back.

## Import

`File → Import from Word or text…` reads `.docx` and `.txt`. It recognises
"ATTO PRIMO", "Scena II", "AMLETO: …", a name in capitals alone on a line,
stage directions in brackets or italics, and a "Personaggi" list. It uses
rules and statistics, not AI, and runs on the computer.

## Code map (`apps/bardo/src`)

| Folder | What |
|---|---|
| `model/` | schema, script data, numbering, index of the script, lists, file format |
| `editor/` | ProseMirror plugins: pagination, autocomplete, keys, commands, automatic blocks |
| `compose/`, `format/`, `send/` | the three phases |
| `send/export*.ts` | neutral export model → Word, OpenDocument, text |
| `send/PrintView.tsx` | copies the pages on screen for PDF and printing |
| `lib/importer.ts` | import from Word or text |
