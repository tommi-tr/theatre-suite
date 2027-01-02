//! What the lights that follow the music listen to (`crates/sound-listen`): the commands of the interface. Nothing is
//! recorded, and no device is open while no effect listens.

use dmx_engine::fx::Sound;
use serde::Serialize;
use sound_listen::{Devices, Listener, Source, Status};

/// What is heard now, for the meter next to the code.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Heard {
    #[serde(flatten)]
    status: Status,
    level: f64,
    beats: f64,
}

#[tauri::command(async)]
pub fn sound_devices() -> Devices {
    sound_listen::devices()
}

#[tauri::command]
pub fn sound_set_source(ear: tauri::State<'_, Listener>, source: Source) {
    ear.set_source(source);
}

/// Asking opens the ear for a few seconds, also without an effect that listens.
#[tauri::command]
pub fn sound_heard(ear: tauri::State<'_, Listener>) -> Heard {
    ear.preview();
    let Sound { level, beats, .. } = ear.sound();
    Heard {
        status: ear.status(),
        level,
        beats,
    }
}
