# Spelling dictionaries

Hunspell dictionaries installed beside Bardo as separate files, unchanged, each with its licence:

| Folder | Dictionary | Licence | Source |
|---|---|---|---|
| `it/` | Italian Writing Aids (dizionario italiano) 5.0 | GPL-3.0 (see `it/LICENSE`) | npm `dictionary-it` 2.0.0 |
| `en/` | en_GB-ise Hunspell dictionary 2020.12.07 | MIT and BSD (see `en/LICENSE`) | npm `dictionary-en-gb` 3.0.0 |
| `en-us/` | en_US Hunspell dictionary 2020.12.07 | MIT and BSD (see `en-us/LICENSE`) | npm `dictionary-en` 4.0.0 |

These files are also the source form of the dictionaries:
https://github.com/tommi-tr/theatre-suite/tree/main/apps/bardo/src-tauri/dictionaries

They are works of their own. Bardo only reads them while it runs (`src/spell.rs`) and works without them: it must never
build them into the program. Whoever wants can change them, or put others with the same names in their place.
