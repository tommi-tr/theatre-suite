# Diaframma — architecture

```
apps/diaframma/
├─ src/                    React interface
│  ├─ App.tsx              window shell, startup (crash recovery, autosave, engine sync)
│  ├─ show/                Show mode: GO bar, cue rows, track panel, waveform editor, dialogs
│  ├─ console/             Console mode: decks, moving waveform, mixer, list
│  ├─ tone/                equalizer curve and ready-made sounds (all modes)
│  ├─ rehearsal/           Rehearsal mode: prepared files, programs, outputs, routing lines, favorites
│  ├─ common/              settings, guide, phone, file menu
│  ├─ state/               zustand stores: document, settings, UI, decks (Console and prepared files)
│  ├─ lib/                 native API bindings, files, autosave, engine/remote sync, demo data
│  └─ i18n/                Italian dictionary (English text is the key)
├─ src-tauri/src/
│  ├─ lib.rs               Tauri setup, commands, clean exit
│  ├─ storage.rs           settings, autosave, crash marker, atomic writes, file search
│  ├─ audio/               Tauri commands and engine threads (the engine is `crates/audio-engine`)
│  ├─ rehearsal/           Windows media sessions, per-program volume/output, restore journal
│  └─ remote/              Chrome extension bridge (127.0.0.1) and phone page (local Wi-Fi)
└─ chrome-extension/       Manifest V3 extension (optional)
```

## Audio engine
- **Threads.** The output callback (cpal/WASAPI) only mixes. Each voice has a decoder thread
  that keeps ~3 s of audio ready in a lock-free ring buffer. A control thread prepares the next
  voices, handles fallbacks and sends the live state to the interface 20 times per second.
  If the window freezes, sound keeps going.
- **Instant GO.** The track in standby (and the next one, when "At end" is Next or Crossfade)
  is decoded in advance.
- **Positions.** The decoder marks every jump (start, loop, speed change) with a `Segment`;
  the callback always knows the exact file time of the sample it plays, so the volume curve,
  fades before the end and the time display are exact.
- **Seamless loops.** Seeks use a short pre-roll that is discarded, so compressed formats
  (MP3, AAC) loop without gaps.
- **Single source of truth.** The interface owns the document and sends it to the engine
  (`engine_sync`); the engine owns what is playing and the standby.

## The engine crate (`crates/audio-engine`, shared with Cue)
- `core.rs` voices, GO and "At end" logic · `decode.rs` decoder threads · `tone.rs` the tone of every
  voice (five movable bands, cuts, distortion, mono, room) · `dsp.rs` curves and fades · `deck/` live decks.
- **Decks** (`deck/`): used twice, for the Console (4) and the prepared files (12).
  `source.rs` keeps the file in memory in pieces, so jumps, loops and speed react at once;
  `reader.rs` reads at any speed (windowed sinc, or WSOLA to keep the pitch) and jumps without clicks;
  `mixer.rs` has no threads or devices and is tested offline; `sink.rs` feeds one device each, with a
  resampler that follows its clock, so decks can play on different outputs together.
- **Protocol** (`deck/protocol.rs` ↔ `src/lib/decks.ts`): the interface sends small commands, the engine
  sends back what is playing about 30 times per second. In the browser `src/lib/deckSim.ts` answers instead.
- **Between modes**: each engine is commanded only by its own mode; `pause_all_sound` and
  `stop_all_sound` act on all of them.

## Rehearsal mode (Windows)
- Media sessions: `GlobalSystemMediaTransportControlsSessionManager`.
- Volume per program: WASAPI `ISimpleAudioVolume`; meters: `IAudioMeterInformation`.
- Output per program: undocumented `IAudioPolicyConfig` (same as EarTrumpet), vtable slots 25/26.
- Every change is written to `rehearsal-journal.json` **before** it is made; on exit, or at the
  next start after a crash, the original values are put back.

## Rehearsal mode (macOS)
Same `Rehearsal` type as on Windows, in `src-tauri/src/rehearsal/mac/`; what can be decided without the system is in
`mac_logic.rs` and is tested on every computer.
- `hal.rs`: outputs, their volume, and the programs that play (process objects of Core Audio, macOS 14.2+). Helpers count
  as their application (`apps.rs`: the tabs of Chrome, the web pages of Safari).
- `router.rs` + `tap.rs`: volume and output of a program. A **process tap** takes its sound (macOS silences the program), a
  **private aggregate device** made of the chosen output and of the tap gives it back with the volume wanted. Made only when
  one of the two is changed, removed when both are back to normal. Both belong to the process: when Diaframma ends, however
  it ends, macOS removes them and the program plays by itself. The journal keeps only the volumes of the outputs.
- `consent.rs`: the permission is asked **before** any tap exists. macOS would ask by itself when a tap starts, but until the
  user answers it holds every call to Core Audio, also the ones that play the show.
- `players.rs`: Spotify, Music, VLC and QuickTime Player through Apple Events, on a thread of its own; each script runs in
  `/usr/bin/osascript` and is stopped after 6 seconds (inside the app one hung for over 30 on a real Mac). A player that is
  closed is never opened.
- Entitlements for a signed and notarised version (hardened runtime): `com.apple.security.automation.apple-events` and
  `com.apple.security.device.audio-input`. The usage texts are already in `Info.plist` and `macos/it.lproj`.

## Files
- `.diaframma` cue list: JSON, `format: "diaframma.cuelist"`, `formatVersion: 3`,
  absolute and relative audio paths. Only the current version is read (no compatibility with
  older files until the suite is published); any other version is refused with a clear message.
- App data folder (`%APPDATA%\it.theatresuite.diaframma`): `settings.json`,
  `autosave/session.json`, `session.lock` (crash marker), `rehearsal-journal.json`.
- All writes are atomic (temporary file + rename). Damaged files are set aside, never fatal.

## Checks
- `pnpm -r typecheck` — TypeScript.
- `pnpm --filter diaframma test` — tone, curves, deck model and simulator, settings, dictionary.
- `cargo test -p audio-engine -p diaframma --lib` — decoder, engine core, decks and DSP tests (run by CI on Windows).
- `pnpm --filter diaframma dev` then open `http://localhost:1420/?demo` in a browser to
  preview the layout with demo data (`&mode=console`, `&decks=4`, `&mode=rehearsal`, `&lang=it`, `&theme=light`).
