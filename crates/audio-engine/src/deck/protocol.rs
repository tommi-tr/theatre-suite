//! What the interface says to the decks and what they answer (JSON, camelCase).

use serde::{Deserialize, Serialize};

use crate::model::{EnvPoint, Eq5, TrackTone};

/// Side of the crossfader a deck is on.
#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum Side {
    A,
    B,
    /// The crossfader does not touch it.
    #[default]
    Thru,
}

/// How the two sides cross.
#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CrossLaw {
    /// Equal power: the loudness stays the same with two different tracks.
    #[default]
    Smooth,
    Linear,
    /// In the middle both are at full level.
    Full,
    /// Both at full level except at the very ends.
    Cut,
}

/// Knobs, faders and switches of a deck.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct DeckParams {
    /// Volume fader, dB (-60 = silence).
    pub volume_db: f64,
    /// Gain before the fader, dB.
    pub gain_db: f64,
    /// -1 … +1.
    pub pan: f64,
    /// 1 = normal.
    pub speed: f64,
    pub keep_pitch: bool,
    pub side: Side,
    /// Output device; None = the main output.
    pub output: Option<String>,
    pub eq: Eq5,
    pub eq_freqs: Option<Eq5>,
    pub tone: TrackTone,
    /// Quick knobs, dB (-60 = kill).
    pub low: f64,
    pub mid: f64,
    pub high: f64,
    /// Filter knob: -1 closes the highs, +1 closes the lows.
    pub sweep: f64,
}

impl Default for DeckParams {
    fn default() -> Self {
        Self {
            volume_db: 0.0,
            gain_db: 0.0,
            pan: 0.0,
            speed: 1.0,
            keep_pitch: false,
            side: Side::Thru,
            output: None,
            eq: [0.0; 5],
            eq_freqs: None,
            tone: TrackTone::default(),
            low: 0.0,
            mid: 0.0,
            high: 0.0,
            sweep: 0.0,
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct MixerParams {
    pub main_db: f64,
    /// Main output; None = the system's default.
    pub output: Option<String>,
    pub law: CrossLaw,
    /// Output for the private listening (headphones); None = not chosen.
    pub prelisten: Option<String>,
    pub prelisten_db: f64,
    /// Fade of Stop all.
    pub stop_all_sec: f64,
}

impl Default for MixerParams {
    fn default() -> Self {
        Self {
            main_db: 0.0,
            output: None,
            law: CrossLaw::Smooth,
            prelisten: None,
            prelisten_db: 0.0,
            stop_all_sec: 1.5,
        }
    }
}

/// What happens when a fade arrives.
#[derive(Clone, Copy, Debug, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum FadeEnd {
    /// The deck stays at that level.
    #[default]
    Stay,
    Pause,
    /// Stops and goes back to its start.
    Stop,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase", rename_all_fields = "camelCase", tag = "op")]
pub enum Cmd {
    Load {
        deck: usize,
        path: String,
        /// Where it starts from, seconds.
        #[serde(default)]
        cue: f64,
        /// Where it is placed now; None = at `cue`.
        #[serde(default)]
        at: Option<f64>,
        #[serde(default)]
        out: Option<f64>,
        #[serde(default)]
        r#loop: Option<(f64, f64)>,
        #[serde(default)]
        envelope: Vec<EnvPoint>,
        /// Other points the deck may jump to (markers).
        #[serde(default)]
        points: Vec<f64>,
        #[serde(default)]
        params: DeckParams,
        #[serde(default)]
        play: bool,
    },
    Unload {
        deck: usize,
    },
    /// The decks start together, on the same sample.
    Play {
        decks: Vec<usize>,
    },
    Pause {
        decks: Vec<usize>,
    },
    /// Stops at once (no click) and goes back to the start point.
    Stop {
        decks: Vec<usize>,
    },
    Seek {
        deck: usize,
        sec: f64,
    },
    Nudge {
        deck: usize,
        by: f64,
    },
    Cue {
        deck: usize,
        sec: f64,
    },
    Points {
        deck: usize,
        points: Vec<f64>,
    },
    Params {
        deck: usize,
        params: DeckParams,
    },
    Loop {
        deck: usize,
        #[serde(default)]
        points: Option<(f64, f64)>,
    },
    LoopLast {
        deck: usize,
        sec: f64,
    },
    Envelope {
        deck: usize,
        points: Vec<EnvPoint>,
    },
    /// Private listening on or off. A deck that is not playing starts only in the headphones.
    Prelisten {
        deck: usize,
        on: bool,
    },
    Fade {
        deck: usize,
        /// Level to reach, 0…1.
        to: f64,
        sec: f64,
        #[serde(default)]
        soft: bool,
        #[serde(default)]
        bend: f64,
        #[serde(default)]
        then: FadeEnd,
        /// Starts the deck, from silence.
        #[serde(default)]
        start: bool,
    },
    /// Changes the fade that is running.
    FadeEdit {
        deck: usize,
        #[serde(default)]
        to: Option<f64>,
        #[serde(default)]
        sec: Option<f64>,
        #[serde(default)]
        soft: Option<bool>,
        #[serde(default)]
        bend: Option<f64>,
    },
    /// Stops the fade and goes back to full level.
    FadeCancel {
        deck: usize,
    },
    Mixer {
        mixer: MixerParams,
    },
    /// Crossfader moved by hand: -1 = side A … +1 = side B.
    Cross {
        value: f64,
    },
    /// Moves the crossfader by itself: the deck that arrives starts, the one that leaves is paused.
    CrossTo {
        to: f64,
        sec: f64,
    },
    CrossHold,
    PauseAll,
    StopAll {
        #[serde(default)]
        immediate: bool,
    },
    /// Which deck the spectrum is computed for.
    Spectrum {
        #[serde(default)]
        deck: Option<usize>,
    },
}

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LiveFade {
    pub from: f64,
    pub to: f64,
    /// Seconds already passed.
    pub t: f64,
    pub sec: f64,
    pub soft: bool,
    pub bend: f64,
    pub then: FadeEnd,
    /// Position in the file when it started.
    pub start: f64,
}

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LiveDeck {
    pub path: Option<String>,
    pub pos: f64,
    pub duration: f64,
    pub playing: bool,
    /// Heard only in the headphones.
    pub private: bool,
    /// Also in the headphones.
    pub prelisten: bool,
    /// Waiting for the file.
    pub waiting: bool,
    pub paused_by_all: bool,
    pub r#loop: Option<(f64, f64)>,
    /// Level of the live fades, 0…1.
    pub level: f64,
    pub fade: Option<LiveFade>,
    /// Peaks after the fader and before it, 0…1.
    pub peak: [f32; 2],
    pub peak_pre: f32,
    /// The file cannot be read any more.
    pub failed: bool,
}

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LiveOutput {
    /// Name asked for; None = the main output.
    pub name: Option<String>,
    pub prelisten: bool,
    pub ready: bool,
    /// Device in use.
    pub device: String,
    /// The device asked for is missing and the main output plays on the default one.
    pub fallback: bool,
    pub error: Option<String>,
}

#[derive(Clone, Debug, Default, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LiveDecks {
    pub decks: Vec<LiveDeck>,
    pub cross: f64,
    /// The crossfader is moving by itself towards this point.
    pub cross_to: Option<f64>,
    /// Seconds left of that movement.
    pub cross_left: f64,
    pub main: [f32; 2],
    pub paused_all: bool,
    pub outputs: Vec<LiveOutput>,
    /// dB, 20 Hz … 20 kHz on a logarithmic scale.
    pub spectrum: Option<Vec<f32>>,
}
