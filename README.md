# Theatre Suite

A family of desktop apps for the theatre. Each app installs and runs on its own,
and all of them share the same look and the same building blocks.

| App | What it does | Status |
|---|---|---|
| **Theatre Suite launcher** (`apps/launcher`) | Installs, opens and updates the apps, one screen for all of them; goes back to an earlier version when needed | in development |
| **Diaframma** (`apps/diaframma`) | Sound cues for shows (GO with the space bar) and control of the audio players open on the computer during rehearsals | in development |
| **Cantinella** (`apps/cantinella`) | Production of a show: rehearsals and availability, budget, departments and contacts, tour, calendar. Local and offline | in development |
| **Bardo** (`apps/bardo`) | Writing scripts on live pages: speeches, stage directions, acts and scenes, characters and automatic lists; formatting models; PDF, Word, LibreOffice and text export | in development |
| **Granvelo** (`apps/granvelo`) | Lighting: stage in 3D, memories, show sequence, DMX output through USB-DMX cables | in development |
| **Video** (`apps/video`) | Everything you project: pictures, videos, PowerPoint slides, titles, surtitles, camera and timers, on one or more screens | in development |
| **Cue** (`apps/cue`) | Live show control: cues placed on the script drive lights, sound and projections; a second computer can run the show too | in development |
| **Site** (`apps/site`) | Download site, guides, FAQ and online rehearsal planning (Italian and English) | not published yet |

## Repository layout

```
apps/            one folder per app
packages/ui      shared visual identity: colours, fonts, icons, components
packages/core    shared logic: languages, themes, undo/redo, formatting
packages/projection   the screens: used by Video and Cue
packages/show-files   reads the files of the other apps
packages/rehearsals   rehearsal planning of the site
crates/          shared Rust code: launcher logic, audio and DMX engines, projection, system menu and printing (`suite-shell`), `suite-link`
docs/            specifications, project status (`docs/00_indice_e_stato.md`, read first) and decisions
```

## Requirements for development

- Node.js 22.12 or newer, pnpm 10 (`corepack enable`)
- Rust (stable), with the MSVC toolchain on Windows or the Xcode command line tools on a Mac
- Windows 10/11 with WebView2 (already present on Windows 11), or macOS 13 or later

```
pnpm install
pnpm diaframma:dev      # run Diaframma in development
pnpm diaframma:build    # build the Windows installer
pnpm launcher:dev       # run the launcher in development
pnpm launcher:build     # build the launcher installer
cargo test -p launcher-core -p suite-link       # tests of the launcher logic
pnpm bardo:dev          # run Bardo in development
pnpm bardo:test         # Bardo's tests
pnpm bardo:build        # build Bardo's Windows installer
pnpm cantinella:dev     # run Cantinella in development
pnpm cantinella:test    # Cantinella's tests
```

`pnpm --filter launcher dev` alone (no Tauri) opens the launcher interface in a normal
browser with sample data, handy for working on the layout.

## Download

Installers for Windows 10/11 and apps for macOS 13 or later are published as
[releases](https://github.com/tommi-tr/theatre-suite/releases) of this repository, one per app (`launcher-v…`,
`diaframma-v…`, `cue-v…` and so on). Start from the launcher: it installs and updates the others. They are not signed yet:
Windows may show "Windows protected your PC" (More info → Run anyway); on a Mac, open System Settings → Privacy & Security
and choose Open Anyway the first time.

## Feedback

Ideas and problems are welcome as [issues](https://github.com/tommi-tr/theatre-suite/issues).
Issues are public: please don't write passwords or private data. The launcher has a
"Send feedback" window that opens a new issue with the text ready.

## License

No license has been chosen yet: for now the source is visible but all rights are reserved.

## Builds

Every pull request and every push to `main` builds each app for Windows and macOS with GitHub Actions: one small workflow per app,
all with the same recipe (`.github/workflows/app.yml`). Open the run and download `<app>-windows` or `<app>-macos` (kept two
days). Running the workflow of an app with `release` set to `beta` or `stable` publishes it (as does a tag `<app>-v<version>`), only when both systems are ready.
