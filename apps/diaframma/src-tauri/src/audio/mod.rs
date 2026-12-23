//! Diaframma's audio: the Tauri commands over the shared engine (`crates/audio-engine`).
//!
//! Independent engines run in the app: Show mode (`engine-state`), the Console decks
//! (`console-state`), the prepared sources of Rehearsal mode (`player-state`) and the test
//! chime (`chime-state`). Each sends its live state through a sink that forwards it to the
//! interface as a Tauri event. Changing mode on screen never touches any of them.

use std::sync::Arc;

use tauri::{AppHandle, Emitter, Manager};

use audio_engine::deck::{DeckEngine, protocol::{Cmd, LiveDecks}};
pub use audio_engine::{Engine, EventSink, decode, list_devices, model, selftest};
use model::*;

/// An engine whose live state reaches the interface as the Tauri event `event`.
pub fn start(app: &AppHandle, event: &'static str, lazy: bool, config: Config) -> Engine {
    let app = app.clone();
    let sink: EventSink = Arc::new(move |event: &str, payload: serde_json::Value| {
        let _ = app.emit(event, payload);
    });
    Engine::start(sink, event, lazy, config)
}

// ---------------- Tauri commands ----------------

#[tauri::command]
pub fn engine_devices() -> Vec<String> {
    list_devices()
}

#[tauri::command]
pub fn engine_set_device(engine: tauri::State<'_, Engine>, name: Option<String>) {
    engine.set_device(name);
}

#[tauri::command]
pub fn engine_sync(engine: tauri::State<'_, Engine>, tracks: Vec<TrackParams>, config: Config) {
    engine.sync(tracks, config);
}

#[tauri::command]
pub fn engine_set_standby(engine: tauri::State<'_, Engine>, track_id: Option<String>) {
    engine.set_standby(track_id);
}

#[tauri::command]
pub fn engine_standby_step(engine: tauri::State<'_, Engine>, delta: i32) {
    engine.standby_step(delta);
}

#[tauri::command]
pub fn engine_go(app: AppHandle) -> Result<(), String> {
    go(&app)
}

#[tauri::command]
pub fn engine_pause(engine: tauri::State<'_, Engine>, track_id: String) {
    engine.toggle_pause(&track_id);
}

#[tauri::command]
pub async fn engine_seek(engine: tauri::State<'_, Engine>, track_id: String, sec: f64) -> Result<(), String> {
    engine.seek(&track_id, sec)
}

/// Stops one track of the cue list at once (a few milliseconds of fade, so it never clicks).
#[tauri::command]
pub fn engine_stop_track(engine: tauri::State<'_, Engine>, track_id: String, sec: Option<f64>) {
    engine.stop_track(&track_id, sec.unwrap_or(0.0));
}

#[tauri::command]
pub fn engine_state(engine: tauri::State<'_, Engine>) -> LiveState {
    engine.live_state()
}

#[tauri::command]
pub async fn engine_analyze(engine: tauri::State<'_, Engine>, path: String) -> Result<TrackInfo, String> {
    if let Some(info) = engine.analyze_cached(&path) {
        return Ok(info);
    }
    let p = path.clone();
    let info = tauri::async_runtime::spawn_blocking(move || decode::analyze(&p)).await.map_err(|e| e.to_string())??;
    engine.store_info(&path, info.clone());
    Ok(info)
}

/// Reliability test (Settings → Test): plays the cue list silently, several times in a row.
#[tauri::command]
pub async fn selftest_run(app: AppHandle, tracks: Vec<TrackParams>, config: Config, runs: u32) -> Result<selftest::TestReport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let progress = |p: selftest::Progress| {
            let _ = app.emit("selftest-progress", &p);
        };
        selftest::run(tracks, config, runs, &progress)
    })
    .await
    .map_err(|e| e.to_string())
}

/// Fine waveform of a file for the live decks: peaks 0…255 and how many there are per second.
#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WaveDetail {
    pub peaks: Vec<u8>,
    pub rate: f64,
}

#[tauri::command]
pub async fn wave_detail(engine: tauri::State<'_, Engine>, path: String) -> Result<WaveDetail, String> {
    let e = engine.inner().clone();
    let info = tauri::async_runtime::spawn_blocking(move || e.analyze(&path)).await.map_err(|e| e.to_string())??;
    Ok(WaveDetail { peaks: info.detail, rate: info.detail_rate })
}

// ---------------- Live decks ----------------
//
// Two separate groups of decks: the Console, and the prepared sources of Rehearsal mode.
// Both speak the same language (`audio_engine::deck::protocol`).

pub struct Console(pub DeckEngine);
pub struct Player(pub DeckEngine);

/// Decks of the Console.
const CONSOLE_DECKS: usize = 4;
/// Sources that can be prepared together in Rehearsal mode.
const PLAYER_DECKS: usize = 12;

/// Starts both groups of decks. No output is opened until a file is loaded.
pub fn start_decks(app: &AppHandle) -> (Console, Player) {
    let make = |event: &'static str, decks: usize, mb: usize| {
        let app = app.clone();
        let sink: EventSink = Arc::new(move |event: &str, payload: serde_json::Value| {
            let _ = app.emit(event, payload);
        });
        DeckEngine::start(sink, event, decks, mb)
    };
    (Console(make("console-state", CONSOLE_DECKS, 96)), Player(make("player-state", PLAYER_DECKS, 48)))
}

#[tauri::command]
pub async fn console_cmd(d: tauri::State<'_, Console>, cmd: Cmd) -> Result<(), String> {
    d.0.cmd(cmd)
}

#[tauri::command]
pub fn console_state(d: tauri::State<'_, Console>) -> LiveDecks {
    d.0.live()
}

#[tauri::command]
pub async fn player_cmd(d: tauri::State<'_, Player>, cmd: Cmd) -> Result<(), String> {
    d.0.cmd(cmd)
}

#[tauri::command]
pub fn player_state(d: tauri::State<'_, Player>) -> LiveDecks {
    d.0.live()
}

// ---------------- Everything together ----------------
//
// Pause all and Stop all act on every sound Diaframma is making, whatever mode is on screen:
// in an emergency nobody has to remember where a sound comes from.

fn decks(app: &AppHandle) -> [DeckEngine; 2] {
    [app.state::<Console>().0.clone(), app.state::<Player>().0.clone()]
}

/// Pauses everything that plays; pressed again, resumes exactly that.
pub fn pause_everything(app: &AppHandle) {
    let show = app.state::<Engine>();
    let decks = decks(app);
    let paused = show.paused_all() || decks.iter().any(|d| d.paused_all());
    if show.paused_all() == paused && (paused || show.playing()) {
        show.pause_all();
    }
    for d in decks {
        if d.paused_all() == paused && (paused || d.playing()) {
            let _ = d.cmd(Cmd::PauseAll);
        }
    }
}

pub fn stop_everything(app: &AppHandle, immediate: bool) {
    app.state::<Engine>().stop_all(immediate);
    app.state::<Chime>().0.stop_all(immediate);
    for d in decks(app) {
        let _ = d.cmd(Cmd::StopAll { immediate });
    }
}

/// GO. While everything is paused it resumes; otherwise it starts the attention track.
pub fn go(app: &AppHandle) -> Result<(), String> {
    let show = app.state::<Engine>();
    if show.paused_all() || decks(app).iter().any(|d| d.paused_all()) {
        pause_everything(app);
        return Ok(());
    }
    show.go()
}

/// What the live decks are doing, for the phone.
pub struct DecksSummary {
    pub paused_all: bool,
    pub playing: bool,
    /// Names of the files on air in the Console.
    pub console: Vec<String>,
}

pub fn decks_summary(app: &AppHandle) -> DecksSummary {
    let [console, player] = decks(app);
    DecksSummary {
        paused_all: console.paused_all() || player.paused_all(),
        playing: console.playing() || player.playing(),
        console: console
            .live()
            .decks
            .iter()
            .filter(|d| d.playing && !d.private)
            .filter_map(|d| d.path.as_deref())
            .map(|p| p.rsplit(['\\', '/']).next().unwrap_or(p).to_string())
            .collect(),
    }
}

#[tauri::command]
pub fn pause_all_sound(app: AppHandle) {
    pause_everything(&app);
}

#[tauri::command]
pub fn stop_all_sound(app: AppHandle, immediate: bool) {
    stop_everything(&app, immediate);
}

// ---------------- Test sound ----------------
//
// Another engine, only for the soft chime of "Test output" (Settings): it plays on top of everything.

pub struct Chime(pub Engine);

#[tauri::command]
pub fn chime_sync(p: tauri::State<'_, Chime>, tracks: Vec<TrackParams>, config: Config) {
    p.0.sync(tracks, config);
}

#[tauri::command]
pub fn chime_play(p: tauri::State<'_, Chime>, track_id: String) -> Result<(), String> {
    p.0.play_now(&track_id)
}

#[tauri::command]
pub fn chime_set_device(p: tauri::State<'_, Chime>, name: Option<String>) {
    p.0.set_device(name);
}
