# @theatre-suite/projection

Everything that decides and draws what is on the screens: the `.tvideo` model, the playback, the renderer. Its native
half is the Tauri plugin `crates/projection`. Video uses both; Cue is meant to use them the same way, so a show looks
identical whoever runs it.

| Need | Use |
|---|---|
| List the steps in a library | `readLibrary(JSON.parse(showJson))` → `items` (id, name, kind, thumb, duration, notes, group) and `show` |
| Files the show needs outside | `neededFiles(show)` |
| Run it | `new Projector(show, host, startId?)` |
| Draw it (preview) | `<ScreenView state={projector.outState("main", true)} />` from `./view` |
| Draw it (output window) | `<OutputWindow />` from `./view` |
| Talk to the native side | `native` |

## Putting it in Cue

**Rust** (`apps/cue/src-tauri`)
1. `Cargo.toml`: `projection = { path = "../../../crates/projection" }`.
2. `build.rs`: as in `apps/video/src-tauri/build.rs` (includes `commands.in`, declares the plugin).
3. `lib.rs`: `.plugin(projection::init(projection::Options { title, browser_args, data_directory }))`. On Windows
   `browser_args` must be **exactly** those of the main window, or WebView2 does not open the second one. When the main
   window is destroyed call `projection::shutdown(app)`: the outputs have no taskbar button.
4. Capabilities: `projection:default` for `main`; for `output-*` copy `apps/video/src-tauri/capabilities/output.json`.
5. CSP: `projection: http://projection.localhost` in `img-src`, `media-src`, `connect-src`; `blob: mediastream:` in `media-src`.

The windows are called `output-<id>` and load `index.html?output=<id>`: Cue's own output window must not use that prefix.
`main` is the label of the operator's window.

**React**
1. In `main.tsx`, `?output=…` renders `<OutputWindow />` and nothing else, on a black page.
2. `const { showJson } = await native.openShow(path)`, then `readLibrary`.
3. Addresses: `native.partUrl(path, step.image.part)` and `native.fileUrl(path, step.video.path)` for every step, once,
   kept in a map; `host.urlOf` answers from it (and `"safety"` → the picture of `show.safety`). Call
   `projector.refresh()` when the map changes. `apps/video/src/lib/media.ts` does this.
4. `new Projector(show, { send: native.sendState, urlOf, live, labels })`; `live` wraps `native.liveStart/liveCommand/
   liveStop` (`apps/video/src/store/stage.ts`), `labels` are the few words of the stage monitor.
5. `native.openOutput(id, output.monitor, false)` for every `show.outputs`; pass the open ids to `projector.setOpen`
   (`native.onOutputs` tells them).
6. `useKeepAwake(true)` (`packages/ui`) during the show.

**A GO of Cue** → `projector.playStep(id)`. `playStep` keeps the steps that follow by themselves working; `go()` and
`back()` follow the order of the file. If the step on is a live PowerPoint, `go()` is a click in PowerPoint: ask
`goMeans(projector.getState())` (`"live" | "step" | "nothing"`). Also `setBlack`, `setSafety`, `setVolume`,
`togglePause`, `seek`, `standby`, `setPattern`. `subscribe` for changes, `dispose` at the end.

`getState()` (`PlayState`) is plain JSON: a secondary computer can receive it and rebuild the same picture with
`buildState`. Times in it are epoch milliseconds, so the clocks of the two must agree.

Rules of the renderer: an output window is black until its first state, the next step is loaded before it is needed,
and transitions only touch opacity, transform and clip-path.
