//! The decks and their mixer, without threads or devices: it is given commands and asked for
//! blocks of sound, so everything can be tested offline.

use std::sync::Arc;

use super::protocol::*;
use super::reader::{RATE, Reader};
use super::source::Source;
use super::spectrum::Spectrum;
use crate::dsp::{bend, db_to_gain, envelope_gain, pan_gains};
use crate::model::{EnvPoint, tone_params};
use crate::tone::{Cut, Isolator, Kind, Tone, sweep_cuts};

/// Frames per block.
pub const BLOCK: usize = 256;
/// Play and pause open and close in 12 ms.
const GATE: f32 = 1.0 / (0.012 * RATE as f32);
/// Seconds that must be in memory before a deck starts or jumps.
const START_SEC: f64 = 0.25;
/// After this long the deck goes on anyway (a slow disk must not block the show).
const PATIENCE: u32 = (2.0 * RATE) as u32 / BLOCK as u32;

/// Where the sound goes.
#[derive(Clone, Debug, PartialEq, Eq, Hash)]
pub enum OutKey {
    Main,
    Named(String),
    Prelisten,
}

pub struct Bus {
    pub key: OutKey,
    pub buf: Vec<f32>,
    gain: f32,
}

/// Gains of the two sides for a crossfader position (-1 … +1).
pub fn cross_gains(law: CrossLaw, cross: f64) -> (f32, f32) {
    let x = ((cross.clamp(-1.0, 1.0) + 1.0) / 2.0) as f32;
    match law {
        CrossLaw::Smooth => {
            let a = x * std::f32::consts::FRAC_PI_2;
            // The very ends are exact silence.
            (
                if x >= 1.0 { 0.0 } else { a.cos() },
                if x <= 0.0 { 0.0 } else { a.sin() },
            )
        }
        CrossLaw::Linear => (1.0 - x, x),
        CrossLaw::Full => ((2.0 * (1.0 - x)).min(1.0), (2.0 * x).min(1.0)),
        CrossLaw::Cut => (((1.0 - x) / 0.04).min(1.0), (x / 0.04).min(1.0)),
    }
}

/// A fade made by hand, in real time (not in the time of the file).
#[derive(Clone, Copy, Debug)]
struct Ride {
    from: f64,
    to: f64,
    t: f64,
    sec: f64,
    soft: bool,
    bend: f64,
    then: FadeEnd,
    /// Position in the file when it started.
    start: f64,
}

impl Ride {
    fn level(&self) -> f64 {
        let u = if self.sec <= 0.0 {
            1.0
        } else {
            (self.t / self.sec).clamp(0.0, 1.0)
        };
        let u = bend(u, self.bend);
        let u = if self.soft {
            u * u * (3.0 - 2.0 * u)
        } else {
            u
        };
        self.from + (self.to - self.from) * u
    }
}

struct Loaded {
    src: Arc<Source>,
    reader: Reader,
    cue: f64,
    out: Option<f64>,
    loop_: Option<(f64, f64)>,
    envelope: Vec<EnvPoint>,
    points: Vec<f64>,
}

impl Drop for Loaded {
    fn drop(&mut self) {
        self.src.close();
    }
}

impl Loaded {
    /// Where the sound stops, seconds (infinite while the length is unknown).
    fn end(&self) -> f64 {
        let total = match self.src.duration() {
            d if d > 0.0 => d,
            _ => f64::INFINITY,
        };
        self.out.unwrap_or(f64::INFINITY).min(total)
    }
    fn ready_at(&self, sec: f64, for_sec: f64) -> bool {
        let r = self.src.rate as f64;
        self.src.ready(sec * r - 2000.0, (sec + for_sec) * r)
    }
}

/// What to do when the gate has closed.
#[derive(Clone, Copy, Debug, PartialEq)]
enum Closing {
    Nothing,
    /// Back to the start point.
    ToCue,
    /// Back to this point (end of the private listening).
    To(f64),
}

struct Deck {
    params: DeckParams,
    loaded: Option<Loaded>,
    /// Takes the place of `loaded` when the deck is silent; the inner None empties the deck.
    swap: Option<Option<Loaded>>,
    playing: bool,
    gate: f32,
    closing: Closing,
    /// Heard only in the headphones; it goes back here at the end.
    private: Option<f64>,
    prelisten: bool,
    /// 0…1: how much reaches the room (closes for the private listening).
    air: f32,
    paused_by_all: bool,
    seek: Option<(f64, u32)>,
    starving: bool,
    level: f64,
    ride: Option<Ride>,
    tone: Tone,
    iso: Isolator,
    low_cut: Cut,
    high_cut: Cut,
    pre: f32,
    fader: f32,
    pan: f32,
    peak: [f32; 2],
    peak_pre: f32,
    /// Blocks until the decoder is told again what matters.
    tell: u32,
}

impl Deck {
    fn new() -> Self {
        Self {
            params: DeckParams::default(),
            loaded: None,
            swap: None,
            playing: false,
            gate: 0.0,
            closing: Closing::Nothing,
            private: None,
            prelisten: false,
            air: 1.0,
            paused_by_all: false,
            seek: None,
            starving: false,
            level: 1.0,
            ride: None,
            tone: Tone::new(RATE as f32),
            iso: Isolator::new(RATE as f32),
            low_cut: Cut::new(Kind::HighPass),
            high_cut: Cut::new(Kind::LowPass),
            pre: 1.0,
            fader: 1.0,
            pan: 0.0,
            peak: [0.0; 2],
            peak_pre: 0.0,
            tell: 0,
        }
    }

    fn position(&self) -> f64 {
        match (self.seek, &self.loaded) {
            (Some((to, _)), _) => to,
            (None, Some(l)) => l.reader.position(),
            _ => 0.0,
        }
    }

    /// Nothing comes out of it any more.
    fn silent(&self) -> bool {
        !self.playing && self.gate <= 0.0
    }

    fn on_air(&self) -> bool {
        self.playing && self.private.is_none()
    }

    fn apply_params(&mut self, p: DeckParams) {
        let p2 = tone_params(&p.eq, p.eq_freqs.as_ref(), &p.tone);
        self.tone.configure(&p2);
        if self.tone.needs_room() {
            self.tone.set_room(Tone::make_room(RATE as f32));
        }
        self.iso.configure([
            db_to_gain(p.low as f32),
            db_to_gain(p.mid as f32),
            db_to_gain(p.high as f32),
        ]);
        if let Some(l) = self.loaded.as_mut() {
            l.reader.set_speed(p.speed, self.gate <= 0.0);
            l.reader.set_keep_pitch(p.keep_pitch);
        }
        self.params = p;
    }

    fn install(&mut self, l: Option<Loaded>) {
        self.loaded = l;
        self.playing = false;
        self.closing = Closing::Nothing;
        self.private = None;
        self.prelisten = false;
        self.air = 1.0;
        self.paused_by_all = false;
        self.starving = false;
        self.level = 1.0;
        self.ride = None;
        self.seek = None;
        self.tell = 0;
        self.tone = Tone::new(RATE as f32);
        self.iso = Isolator::new(RATE as f32);
        self.apply_params(self.params.clone());
    }

    fn pause(&mut self, closing: Closing) {
        self.playing = false;
        self.closing = closing;
        if self.gate <= 0.0 {
            self.closed();
        }
    }

    /// The gate has just closed.
    fn closed(&mut self) {
        let to = match self.closing {
            Closing::Nothing => None,
            Closing::ToCue => self.loaded.as_ref().map(|l| l.cue),
            Closing::To(s) => Some(s),
        };
        self.closing = Closing::Nothing;
        if let Some(to) = to {
            self.seek = Some((to, 0));
        }
        if self.private.take().is_some() {
            self.prelisten = false;
        }
        self.air = 1.0;
        if let Some(l) = self.swap.take() {
            self.install(l);
        }
    }

    fn stop(&mut self) {
        self.ride = None;
        self.level = 1.0;
        self.paused_by_all = false;
        self.pause(Closing::ToCue);
    }

    /// Tells the decoder which parts of the file matter now.
    fn want(&self) {
        let Some(l) = &self.loaded else { return };
        let r = l.src.rate as f64;
        let mut points: Vec<f64> = vec![l.cue * r];
        if let Some((a, _)) = l.loop_ {
            points.push(a * r);
        }
        if let Some(p) = self.private {
            points.push(p * r);
        }
        points.extend(l.points.iter().take(24).map(|p| p * r));
        l.src.set_wanted(self.position() * r, &points);
    }

    fn ready_to_start(&self) -> bool {
        match &self.loaded {
            Some(l) => self.seek.is_none() && l.ready_at(l.reader.position(), START_SEC),
            None => true,
        }
    }
}

#[derive(Clone, Copy, Debug)]
struct CrossRide {
    from: f64,
    to: f64,
    t: f64,
    sec: f64,
}

/// Decks waiting to start together.
struct Starting {
    decks: Vec<usize>,
    /// Private listening: only in the headphones.
    private: bool,
    blocks: u32,
}

pub struct Mixer {
    decks: Vec<Deck>,
    params: MixerParams,
    cross: f64,
    cross_ride: Option<CrossRide>,
    starting: Vec<Starting>,
    paused_all: bool,
    pub buses: Vec<Bus>,
    main_peak: [f32; 2],
    spectrum: Spectrum,
    spectrum_deck: Option<usize>,
    /// Memory each file may use, MB.
    budget_mb: usize,
}

/// A command with the file already opened (opening may take time: it is done elsewhere).
pub enum Prepared {
    Plain(Cmd),
    Load(Cmd, Arc<Source>),
}

impl Mixer {
    pub fn new(decks: usize, budget_mb: usize) -> Self {
        Self {
            decks: (0..decks).map(|_| Deck::new()).collect(),
            params: MixerParams::default(),
            cross: 0.0,
            cross_ride: None,
            starting: Vec::new(),
            paused_all: false,
            buses: vec![Bus {
                key: OutKey::Main,
                buf: vec![0.0; BLOCK * 2],
                gain: 1.0,
            }],
            main_peak: [0.0; 2],
            spectrum: Spectrum::default(),
            spectrum_deck: None,
            budget_mb,
        }
    }

    /// Opens the file of a Load: call it outside the audio threads.
    pub fn prepare(cmd: Cmd, budget_mb: usize) -> Result<Prepared, String> {
        if let Cmd::Load { path, at, cue, .. } = &cmd {
            let src = Source::open(path, at.unwrap_or(*cue), budget_mb)?;
            return Ok(Prepared::Load(cmd, src));
        }
        Ok(Prepared::Plain(cmd))
    }

    #[cfg(test)]
    fn run(&mut self, cmd: Cmd) {
        let c = Self::prepare(cmd, self.budget_mb).unwrap();
        self.apply(c);
    }

    pub fn budget_mb(&self) -> usize {
        self.budget_mb
    }
    pub fn params(&self) -> &MixerParams {
        &self.params
    }

    /// Something is making sound or is about to.
    pub fn active(&self) -> bool {
        !self.starting.is_empty() || self.decks.iter().any(|d| !d.silent())
    }
    pub fn any_loaded(&self) -> bool {
        self.decks.iter().any(|d| d.loaded.is_some())
    }

    /// Outputs the loaded decks need.
    pub fn outputs(&self) -> Vec<OutKey> {
        let mut v = Vec::new();
        if self.any_loaded() {
            v.push(OutKey::Main);
            for d in self.decks.iter().filter(|d| d.loaded.is_some()) {
                let k = self.key_of(&d.params);
                if !v.contains(&k) {
                    v.push(k);
                }
            }
            if self.params.prelisten.is_some() {
                v.push(OutKey::Prelisten);
            }
        }
        v
    }

    fn key_of(&self, p: &DeckParams) -> OutKey {
        match &p.output {
            Some(n) if self.params.output.as_ref() != Some(n) => OutKey::Named(n.clone()),
            _ => OutKey::Main,
        }
    }

    pub fn paused_all(&self) -> bool {
        self.paused_all
    }

    fn forget_start(&mut self, deck: usize) {
        for s in self.starting.iter_mut() {
            s.decks.retain(|d| *d != deck);
        }
        self.starting.retain(|s| !s.decks.is_empty());
    }

    fn start(&mut self, decks: Vec<usize>, private: bool) {
        let mut list = Vec::new();
        for i in decks {
            self.forget_start(i);
            let Some(d) = self.decks.get_mut(i) else {
                continue;
            };
            if d.swap.is_none() && d.loaded.is_none() {
                continue;
            }
            if !private && let Some(from) = d.private {
                // From the headphones to the room: from the point it was at before.
                d.seek = Some((from, 0));
                d.private = None;
                d.air = 0.0;
                d.prelisten = false;
                d.fader = f32::NAN;
            }
            d.paused_by_all = false;
            if d.playing {
                continue;
            }
            let at_end = d
                .loaded
                .as_ref()
                .is_some_and(|l| d.position() >= l.end() - 0.02);
            if at_end {
                d.seek = d.loaded.as_ref().map(|l| (l.cue, 0));
            }
            list.push(i);
        }
        if !list.is_empty() {
            self.starting.push(Starting {
                decks: list,
                private,
                blocks: 0,
            });
        }
    }

    pub fn apply(&mut self, cmd: Prepared) {
        match cmd {
            Prepared::Load(cmd, src) => self.load(cmd, src),
            Prepared::Plain(cmd) => self.plain(cmd),
        }
    }

    fn load(&mut self, cmd: Cmd, src: Arc<Source>) {
        let Cmd::Load {
            deck,
            cue,
            at,
            out,
            r#loop,
            envelope,
            points,
            params,
            play,
            ..
        } = cmd
        else {
            return;
        };
        self.forget_start(deck);
        let Some(d) = self.decks.get_mut(deck) else {
            return;
        };
        let mut reader = Reader::new(src.clone());
        reader.set_speed(params.speed, true);
        reader.set_keep_pitch(params.keep_pitch);
        reader.set_loop(r#loop.filter(|(a, b)| b > a));
        reader.place(at.unwrap_or(cue));
        let l = Loaded {
            src,
            reader,
            cue: cue.max(0.0),
            out,
            loop_: r#loop.filter(|(a, b)| b > a),
            envelope,
            points,
        };
        d.params = params;
        if d.silent() {
            d.install(Some(l));
        } else {
            d.swap = Some(Some(l));
            d.pause(Closing::Nothing);
        }
        if play {
            self.start(vec![deck], false);
        }
    }

    fn plain(&mut self, cmd: Cmd) {
        match cmd {
            Cmd::Load { .. } => {}
            Cmd::Unload { deck } => {
                self.forget_start(deck);
                if let Some(d) = self.decks.get_mut(deck) {
                    if d.silent() {
                        d.install(None);
                    } else {
                        d.swap = Some(None);
                        d.pause(Closing::Nothing);
                    }
                }
            }
            Cmd::Play { decks } => self.start(decks, false),
            Cmd::Pause { decks } => {
                for i in decks {
                    self.forget_start(i);
                    if let Some(d) = self.decks.get_mut(i) {
                        let back = match d.private {
                            Some(s) => Closing::To(s),
                            None => Closing::Nothing,
                        };
                        d.pause(back);
                    }
                }
            }
            Cmd::Stop { decks } => {
                for i in decks {
                    self.forget_start(i);
                    if let Some(d) = self.decks.get_mut(i) {
                        d.stop();
                    }
                }
            }
            Cmd::Seek { deck, sec } => self.seek(deck, sec),
            Cmd::Nudge { deck, by } => {
                if let Some(d) = self.decks.get(deck) {
                    let to = d.position() + by;
                    self.seek(deck, to);
                }
            }
            Cmd::Cue { deck, sec } => {
                if let Some(l) = self.loaded(deck) {
                    l.cue = sec.max(0.0);
                }
            }
            Cmd::Points { deck, points } => {
                if let Some(l) = self.loaded(deck) {
                    l.points = points;
                }
            }
            Cmd::Params { deck, params } => {
                if let Some(d) = self.decks.get_mut(deck) {
                    d.apply_params(params);
                }
            }
            Cmd::Loop { deck, points } => {
                if let Some(l) = self.loaded(deck) {
                    l.loop_ = points.filter(|(a, b)| b - a >= 0.02);
                    l.reader.set_loop(l.loop_);
                }
            }
            Cmd::LoopLast { deck, sec } => {
                if let Some(l) = self.loaded(deck) {
                    // The end is just ahead, so the jump happens now.
                    let b = l.reader.position() + 0.012;
                    let a = (b - sec.max(0.05)).max(0.0);
                    if b - a >= 0.02 {
                        l.loop_ = Some((a, b));
                        l.reader.set_loop(l.loop_);
                    }
                }
            }
            Cmd::Envelope { deck, points } => {
                if let Some(l) = self.loaded(deck) {
                    l.envelope = points;
                }
            }
            Cmd::Prelisten { deck, on } => {
                // About to play on air: it is only added to the headphones.
                let starting = self
                    .starting
                    .iter()
                    .any(|s| !s.private && s.decks.contains(&deck));
                let Some(d) = self.decks.get_mut(deck) else {
                    return;
                };
                if d.loaded.is_none() {
                    return;
                }
                if on {
                    d.prelisten = true;
                    if !d.playing && !starting {
                        let from = d.position();
                        d.private = Some(from);
                        d.air = 0.0;
                        self.start(vec![deck], true);
                    }
                } else if let Some(from) = d.private {
                    d.prelisten = false;
                    self.forget_start(deck);
                    self.decks[deck].pause(Closing::To(from));
                } else {
                    d.prelisten = false;
                }
            }
            Cmd::Fade {
                deck,
                to,
                sec,
                soft,
                bend,
                then,
                start,
            } => {
                let Some(d) = self.decks.get_mut(deck) else {
                    return;
                };
                if d.loaded.is_none() && d.swap.is_none() {
                    return;
                }
                let begin = start && !d.on_air();
                d.ride = Some(Ride {
                    from: if begin { 0.0 } else { d.level },
                    to: to.clamp(0.0, 1.0),
                    t: 0.0,
                    sec: sec.max(0.0),
                    soft,
                    bend,
                    then,
                    start: d.private.unwrap_or(d.position()),
                });
                if begin {
                    d.level = 0.0;
                    self.start(vec![deck], false);
                }
            }
            Cmd::FadeEdit {
                deck,
                to,
                sec,
                soft,
                bend,
            } => {
                if let Some(r) = self.decks.get_mut(deck).and_then(|d| d.ride.as_mut()) {
                    if let Some(v) = to {
                        r.to = v.clamp(0.0, 1.0);
                        if r.to > 0.0 {
                            r.then = FadeEnd::Stay;
                        }
                    }
                    if let Some(v) = sec {
                        r.sec = v.max(0.05);
                    }
                    if let Some(v) = soft {
                        r.soft = v;
                    }
                    if let Some(v) = bend {
                        r.bend = v.clamp(-1.0, 1.0);
                    }
                }
            }
            Cmd::FadeCancel { deck } => {
                if let Some(d) = self.decks.get_mut(deck) {
                    let pos = d.position();
                    d.ride = (d.level < 1.0 && d.playing).then_some(Ride {
                        from: d.level,
                        to: 1.0,
                        t: 0.0,
                        sec: 0.4,
                        soft: true,
                        bend: 0.0,
                        then: FadeEnd::Stay,
                        start: pos,
                    });
                    if d.ride.is_none() {
                        d.level = 1.0;
                    }
                }
            }
            Cmd::Mixer { mixer } => {
                if mixer.cross != self.params.cross {
                    // Moved by hand: it wins over the automatic movement.
                    self.cross_ride = None;
                    self.cross = mixer.cross.clamp(-1.0, 1.0);
                }
                self.params = mixer;
            }
            Cmd::CrossTo { to, sec } => {
                let to = to.clamp(-1.0, 1.0);
                let coming = if to >= 0.0 { Side::B } else { Side::A };
                let start: Vec<usize> = (0..self.decks.len())
                    .filter(|i| {
                        let d = &self.decks[*i];
                        d.loaded.is_some() && d.params.side == coming && !d.on_air()
                    })
                    .collect();
                // One deck comes in: with two on that side, only those already chosen to play.
                let already = self
                    .decks
                    .iter()
                    .any(|d| d.params.side == coming && d.on_air());
                if !already {
                    let first: Vec<usize> = start.into_iter().take(1).collect();
                    self.start(first, false);
                }
                self.cross_ride = Some(CrossRide {
                    from: self.cross,
                    to,
                    t: 0.0,
                    sec: sec.max(0.02),
                });
            }
            Cmd::CrossHold => self.cross_ride = None,
            Cmd::PauseAll => self.toggle_pause_all(),
            Cmd::StopAll { immediate } => self.stop_all(immediate),
            Cmd::Spectrum { deck } => {
                if self.spectrum_deck != deck {
                    self.spectrum_deck = deck;
                    self.spectrum.clear();
                }
            }
        }
    }

    fn loaded(&mut self, deck: usize) -> Option<&mut Loaded> {
        self.decks.get_mut(deck)?.loaded.as_mut()
    }

    fn seek(&mut self, deck: usize, sec: f64) {
        if let Some(d) = self.decks.get_mut(deck)
            && let Some(l) = &d.loaded
        {
            let end = l.end();
            let max = if end.is_finite() { end - 0.05 } else { sec };
            d.seek = Some((sec.min(max).max(0.0), 0));
            d.want();
        }
    }

    pub fn toggle_pause_all(&mut self) {
        if self.paused_all {
            self.resume_all();
            return;
        }
        let mut any = false;
        for i in 0..self.decks.len() {
            let waiting = self.starting.iter().any(|s| s.decks.contains(&i));
            self.forget_start(i);
            let d = &mut self.decks[i];
            if d.playing || waiting {
                if d.private.is_some() {
                    // The private listening just ends.
                    let from = d.private.unwrap_or(0.0);
                    d.pause(Closing::To(from));
                    continue;
                }
                d.pause(Closing::Nothing);
                d.paused_by_all = true;
                any = true;
            }
        }
        self.paused_all = any;
    }

    pub fn resume_all(&mut self) {
        self.paused_all = false;
        let list: Vec<usize> = (0..self.decks.len())
            .filter(|i| self.decks[*i].paused_by_all)
            .collect();
        self.start(list, false);
    }

    pub fn stop_all(&mut self, immediate: bool) {
        self.paused_all = false;
        self.cross_ride = None;
        self.starting.clear();
        let sec = self.params.stop_all_sec;
        for d in self.decks.iter_mut() {
            if !d.playing {
                if d.paused_by_all {
                    d.stop();
                }
                continue;
            }
            if immediate || sec < 0.03 || d.private.is_some() {
                d.stop();
            } else {
                d.ride = Some(Ride {
                    from: d.level,
                    to: 0.0,
                    t: 0.0,
                    sec,
                    soft: false,
                    bend: 0.0,
                    then: FadeEnd::Stop,
                    start: d.position(),
                });
            }
        }
    }

    // ---------------- Sound ----------------

    /// Makes the next [`BLOCK`] frames; they are left in `buses`.
    pub fn block(&mut self) {
        // Buses for the outputs in use.
        let wanted = self.outputs();
        self.buses
            .retain(|b| b.key == OutKey::Main || wanted.contains(&b.key));
        for k in wanted {
            if !self.buses.iter().any(|b| b.key == k) {
                self.buses.push(Bus {
                    key: k,
                    buf: vec![0.0; BLOCK * 2],
                    gain: f32::NAN,
                });
            }
        }
        for b in self.buses.iter_mut() {
            b.buf.fill(0.0);
        }
        self.serve_starts();
        self.move_cross();
        let (ga, gb) = cross_gains(self.params.law, self.cross);
        for i in 0..self.decks.len() {
            let side = match self.decks[i].params.side {
                Side::A => ga,
                Side::B => gb,
                Side::Thru => 1.0,
            };
            self.deck_block(i, side);
        }
        self.finish_buses();
        if self.paused_all && !self.decks.iter().any(|d| d.paused_by_all) {
            self.paused_all = false;
        }
    }

    fn serve_starts(&mut self) {
        let mut i = 0;
        while i < self.starting.len() {
            let s = &mut self.starting[i];
            s.blocks += 1;
            let ready = s
                .decks
                .iter()
                .all(|d| self.decks[*d].ready_to_start() && self.decks[*d].swap.is_none());
            if ready || s.blocks > PATIENCE {
                let s = self.starting.remove(i);
                for k in s.decks {
                    let d = &mut self.decks[k];
                    d.playing = true;
                    d.closing = Closing::Nothing;
                    if !s.private {
                        d.private = None;
                        d.air = 1.0;
                    }
                    if d.gate <= 0.0 {
                        // From silence: the fader is already where it has to be.
                        d.fader = f32::NAN;
                    }
                }
            } else {
                i += 1;
            }
        }
    }

    fn move_cross(&mut self) {
        if self.paused_all {
            return;
        }
        let Some(mut r) = self.cross_ride else { return };
        // It waits for the deck that arrives.
        let coming = if r.to >= 0.0 { Side::B } else { Side::A };
        if self
            .starting
            .iter()
            .any(|s| s.decks.iter().any(|d| self.decks[*d].params.side == coming))
        {
            return;
        }
        r.t += BLOCK as f64 / RATE;
        let u = (r.t / r.sec).min(1.0);
        self.cross = r.from + (r.to - r.from) * u;
        self.params.cross = self.cross;
        self.cross_ride = Some(r);
        if u >= 1.0 {
            self.cross = r.to;
            self.params.cross = r.to;
            self.cross_ride = None;
            let gone = if r.to >= 1.0 {
                Side::A
            } else if r.to <= -1.0 {
                Side::B
            } else {
                return;
            };
            for d in self.decks.iter_mut() {
                if d.params.side == gone && d.on_air() {
                    d.pause(Closing::Nothing);
                }
            }
        }
    }

    fn deck_block(&mut self, i: usize, side: f32) {
        let key = self.key_of(&self.decks[i].params);
        let spectrum = self.spectrum_deck == Some(i);
        let d = &mut self.decks[i];
        d.peak = d.peak.map(|p| p * 0.94);
        d.peak_pre *= 0.94;
        if d.loaded.is_none() {
            return;
        }
        // A jump waiting for its part of the file.
        if let Some((to, waited)) = d.seek {
            let l = d.loaded.as_mut().expect("checked above");
            if l.ready_at(to, 0.1) || waited > PATIENCE {
                if d.gate <= 0.0 {
                    l.reader.place(to);
                } else {
                    l.reader.jump(to);
                }
                d.seek = None;
            } else {
                d.seek = Some((to, waited + 1));
            }
        }
        if d.tell == 0 {
            d.want();
            d.tell = 16;
        }
        d.tell -= 1;
        if d.silent() {
            if spectrum {
                self.spectrum.clear();
            }
            return;
        }
        let l = d.loaded.as_mut().expect("checked above");
        l.reader.set_end(l.end());
        let pos = l.reader.position();
        // The decoder is late: the sound closes gently and waits, instead of breaking.
        let need = if d.starving { START_SEC } else { 0.06 };
        d.starving = !l.ready_at(pos, need * l.reader.step().max(1.0));
        let gate_to = if d.playing && !d.starving { 1.0 } else { 0.0 };

        let (cut_lo, cut_hi) = sweep_cuts(d.params.sweep as f32);
        d.low_cut.update(cut_lo, 0.25, RATE as f32);
        d.high_cut.update(cut_hi, 0.25, RATE as f32);
        let sweeping = cut_lo > 0.0 || cut_hi > 0.0 || !d.low_cut.off() || !d.high_cut.off();
        let pre_to = db_to_gain(d.params.gain_db as f32);
        let fader_to = db_to_gain(d.params.volume_db as f32) * side;
        let air_to = if d.private.is_some() { 0.0 } else { 1.0 };
        let pan_to = d.params.pan as f32;
        let bus = self.buses.iter().position(|b| b.key == key);
        let phones = self.buses.iter().position(|b| b.key == OutKey::Prelisten);
        let mut target = 0.0;
        let mut pans = pan_gains(d.pan);
        let mut arrived: Option<FadeEnd> = None;
        let mut ended = false;
        for f in 0..BLOCK {
            if f % 32 == 0 {
                if let Some(r) = d.ride.as_mut() {
                    if d.playing && !d.starving {
                        r.t += 32.0 / RATE;
                    }
                    d.level = r.level();
                    if r.t >= r.sec {
                        d.level = r.to;
                        arrived = Some(r.then);
                        d.ride = None;
                    }
                }
                let env = envelope_gain(&l.envelope, l.reader.position());
                target = fader_to * env * (d.level * d.level) as f32;
                if d.fader.is_nan() {
                    d.fader = target;
                    d.pre = pre_to;
                    d.pan = pan_to;
                }
                pans = pan_gains(d.pan);
            }
            if d.gate <= 0.0 && gate_to <= 0.0 {
                break;
            }
            d.gate = if gate_to > d.gate {
                (d.gate + GATE).min(1.0)
            } else if gate_to < d.gate {
                (d.gate - GATE).max(0.0)
            } else {
                d.gate
            };
            d.air = if air_to > d.air {
                (d.air + GATE).min(1.0)
            } else {
                (d.air - GATE).max(air_to)
            };
            d.pre += (pre_to - d.pre) * 0.003;
            d.fader += (target - d.fader) * 0.003;
            d.pan += (pan_to - d.pan) * 0.002;
            let (a, b) = l.reader.next_frame();
            let (a, b) = d.tone.process(a, b);
            let (a, b) = d.iso.process(a, b);
            let (a, b) = if sweeping {
                let (a, b) = d.low_cut.process(cut_lo > 0.0, a, b);
                d.high_cut.process(cut_hi > 0.0, a, b)
            } else {
                (a, b)
            };
            // The last 5 ms before the end close by themselves.
            let tail = (l.reader.left() * 200.0).clamp(0.0, 1.0) as f32;
            let g = d.pre * d.gate * if l.loop_.is_some() { 1.0 } else { tail };
            let (a, b) = (a * g, b * g);
            d.peak_pre = d.peak_pre.max(a.abs()).max(b.abs());
            if spectrum {
                self.spectrum.push(0.5 * (a + b));
            }
            if d.prelisten
                && let Some(p) = phones
            {
                self.buses[p].buf[f * 2] += a;
                self.buses[p].buf[f * 2 + 1] += b;
            }
            let g = d.fader * d.air;
            let (a, b) = (a * g * pans.0, b * g * pans.1);
            d.peak[0] = d.peak[0].max(a.abs());
            d.peak[1] = d.peak[1].max(b.abs());
            if let Some(m) = bus {
                self.buses[m].buf[f * 2] += a;
                self.buses[m].buf[f * 2 + 1] += b;
            }
            if l.reader.finished() {
                ended = true;
                break;
            }
        }
        if d.starving && d.gate <= 0.0 {
            l.reader.refresh();
        }
        match arrived {
            Some(FadeEnd::Pause) => {
                d.pause(Closing::Nothing);
                d.level = 1.0;
            }
            Some(FadeEnd::Stop) => d.stop(),
            _ => {}
        }
        if ended {
            d.gate = 0.0;
            let back = match d.private {
                Some(s) => Closing::To(s),
                None => Closing::ToCue,
            };
            d.ride = None;
            d.level = 1.0;
            d.pause(back);
        } else if !d.playing && d.gate <= 0.0 {
            d.closed();
        }
    }

    fn finish_buses(&mut self) {
        let main = db_to_gain(self.params.main_db as f32);
        let phones = db_to_gain(self.params.prelisten_db as f32);
        self.main_peak = self.main_peak.map(|p| p * 0.94);
        for b in self.buses.iter_mut() {
            let to = if b.key == OutKey::Prelisten {
                phones
            } else {
                main
            };
            if b.gain.is_nan() {
                b.gain = to;
            }
            for fr in b.buf.chunks_exact_mut(2) {
                b.gain += (to - b.gain) * 0.003;
                fr[0] = soft_clip(fr[0] * b.gain);
                fr[1] = soft_clip(fr[1] * b.gain);
                if b.key == OutKey::Main {
                    self.main_peak[0] = self.main_peak[0].max(fr[0].abs());
                    self.main_peak[1] = self.main_peak[1].max(fr[1].abs());
                }
            }
        }
    }

    // ---------------- For the interface ----------------

    pub fn live(&self) -> LiveDecks {
        let ms = |v: f64| (v * 1000.0).round() / 1000.0;
        let pk = |v: f32| (v * 1000.0).round() / 1000.0;
        LiveDecks {
            decks: self
                .decks
                .iter()
                .enumerate()
                .map(|(i, d)| {
                    let l = d.loaded.as_ref();
                    let starting = self.starting.iter().any(|s| s.decks.contains(&i));
                    LiveDeck {
                        path: l.map(|l| l.src.path.clone()),
                        pos: ms(d.position()),
                        duration: ms(l.map(|l| l.src.duration()).unwrap_or(0.0)),
                        playing: d.playing || starting,
                        private: d.private.is_some(),
                        prelisten: d.prelisten,
                        waiting: starting || d.starving,
                        paused_by_all: d.paused_by_all,
                        r#loop: l.and_then(|l| l.loop_),
                        level: ms(d.level),
                        fade: d.ride.map(|r| LiveFade {
                            from: r.from,
                            to: r.to,
                            t: ms(r.t),
                            sec: r.sec,
                            soft: r.soft,
                            bend: r.bend,
                            then: r.then,
                            start: ms(r.start),
                        }),
                        peak: d.peak.map(pk),
                        peak_pre: pk(d.peak_pre),
                        failed: l.is_some_and(|l| l.src.failed()),
                    }
                })
                .collect(),
            cross: ms(self.cross),
            cross_to: self.cross_ride.map(|r| r.to),
            cross_left: self.cross_ride.map(|r| ms(r.sec - r.t)).unwrap_or(0.0),
            main: self.main_peak.map(pk),
            paused_all: self.paused_all,
            outputs: Vec::new(),
            spectrum: self
                .spectrum_deck
                .and_then(|i| self.decks.get(i))
                .filter(|d| !d.silent())
                .map(|_| self.spectrum.bars(RATE as f32)),
        }
    }
}

/// Untouched up to 0.89 (-1 dB), then it bends towards 1 instead of breaking.
fn soft_clip(x: f32) -> f32 {
    const T: f32 = 0.89;
    let a = x.abs();
    if a <= T {
        x
    } else {
        (T + (1.0 - T) * ((a - T) / (1.0 - T)).tanh()).copysign(x)
    }
}

#[cfg(test)]
mod tests {
    use super::super::reader::tests::{pitch, rms, sine, wav};
    use super::*;
    use std::time::Duration;

    fn load(deck: usize, path: &str) -> Cmd {
        Cmd::Load {
            deck,
            path: path.into(),
            cue: 0.0,
            at: None,
            out: None,
            r#loop: None,
            envelope: vec![],
            points: vec![],
            params: DeckParams::default(),
            play: false,
        }
    }
    fn set(m: &mut Mixer, deck: usize, f: impl Fn(&mut DeckParams)) {
        let mut p = m.decks[deck].params.clone();
        f(&mut p);
        m.run(Cmd::Params { deck, params: p });
    }
    fn mixer(m: &mut Mixer, f: impl Fn(&mut MixerParams)) {
        let mut p = m.params.clone();
        f(&mut p);
        m.run(Cmd::Mixer { mixer: p });
    }
    fn wait(m: &Mixer) {
        let t0 = std::time::Instant::now();
        while !m.decks.iter().all(|d| {
            d.loaded
                .as_ref()
                .is_none_or(|l| l.src.ready(0.0, l.src.frames() as f64))
        }) {
            assert!(t0.elapsed() < Duration::from_secs(20));
            std::thread::sleep(Duration::from_millis(2));
        }
    }
    /// Plays `sec` seconds; left channel of an output.
    fn play(m: &mut Mixer, sec: f64, key: &OutKey) -> Vec<f32> {
        let mut out = Vec::new();
        for _ in 0..(sec * RATE / BLOCK as f64).round() as usize {
            m.block();
            match m.buses.iter().find(|b| b.key == *key) {
                Some(b) => out.extend(b.buf.iter().step_by(2)),
                None => out.extend([0.0; BLOCK]),
            }
        }
        out
    }
    fn main(m: &mut Mixer, sec: f64) -> Vec<f32> {
        play(m, sec, &OutKey::Main)
    }
    fn worst(x: &[f32]) -> f32 {
        x.windows(2)
            .map(|w| (w[1] - w[0]).abs())
            .fold(0.0, f32::max)
    }
    fn two() -> Mixer {
        let mut m = Mixer::new(4, 64);
        m.run(load(0, &wav("a.wav", 48000, 8.0, sine(400.0, 0.25))));
        m.run(load(1, &wav("b.wav", 44100, 8.0, sine(1000.0, 0.25))));
        wait(&m);
        m
    }
    const LEVEL: f32 = 0.25 * std::f32::consts::FRAC_1_SQRT_2;

    #[test]
    fn crossfade_laws() {
        for law in [
            CrossLaw::Smooth,
            CrossLaw::Linear,
            CrossLaw::Full,
            CrossLaw::Cut,
        ] {
            assert_eq!(cross_gains(law, -1.0), (1.0, 0.0), "{law:?}");
            let (a, b) = cross_gains(law, 1.0);
            assert!(a.abs() < 1e-6 && (b - 1.0).abs() < 1e-6, "{law:?}");
            // Never backwards.
            let mut last = cross_gains(law, -1.0);
            for i in 1..=40 {
                let g = cross_gains(law, -1.0 + i as f64 / 20.0);
                assert!(g.0 <= last.0 + 1e-6 && g.1 >= last.1 - 1e-6, "{law:?}");
                last = g;
            }
        }
        for i in 0..=20 {
            let (a, b) = cross_gains(CrossLaw::Smooth, -1.0 + i as f64 / 10.0);
            assert!(
                (a * a + b * b - 1.0).abs() < 1e-5,
                "same loudness everywhere"
            );
            let (a, b) = cross_gains(CrossLaw::Linear, -1.0 + i as f64 / 10.0);
            assert!((a + b - 1.0).abs() < 1e-6);
        }
        assert_eq!(cross_gains(CrossLaw::Full, 0.0), (1.0, 1.0));
        assert_eq!(cross_gains(CrossLaw::Cut, 0.8), (1.0, 1.0));
    }

    #[test]
    fn two_decks_play_together_and_the_crossfader_chooses() {
        let mut m = two();
        set(&mut m, 0, |p| p.side = Side::A);
        set(&mut m, 1, |p| p.side = Side::B);
        mixer(&mut m, |p| p.law = CrossLaw::Full);
        m.run(Cmd::Play { decks: vec![0, 1] });
        let x = main(&mut m, 1.0);
        // Two different tones: their energies add up.
        assert!((rms(&x[4800..]) / LEVEL - std::f32::consts::SQRT_2).abs() < 0.03);
        assert_eq!(m.live().decks[0].pos, m.live().decks[1].pos, "same start");
        mixer(&mut m, |p| p.cross = -1.0);
        let x = main(&mut m, 1.0);
        assert!((pitch(&x[9600..]) - 400.0).abs() < 0.5);
        mixer(&mut m, |p| p.cross = 1.0);
        let x = main(&mut m, 1.0);
        assert!((pitch(&x[9600..]) - 1000.0).abs() < 0.5);
        assert!((rms(&x[9600..]) - LEVEL).abs() < 0.002);
    }

    #[test]
    fn the_automatic_crossfade_starts_one_and_pauses_the_other() {
        let mut m = two();
        set(&mut m, 0, |p| p.side = Side::A);
        set(&mut m, 1, |p| p.side = Side::B);
        mixer(&mut m, |p| p.cross = -1.0);
        m.run(Cmd::Play { decks: vec![0] });
        main(&mut m, 0.5);
        m.run(Cmd::CrossTo { to: 1.0, sec: 2.0 });
        let x = main(&mut m, 2.1);
        assert!(worst(&x) < 0.06, "no clicks");
        // Equal power: the level holds all along.
        for w in x.chunks_exact(4800) {
            assert!((rms(w) / LEVEL - 1.0).abs() < 0.1, "{}", rms(w) / LEVEL);
        }
        main(&mut m, 0.1);
        let l = m.live();
        assert!(!l.decks[0].playing && l.decks[1].playing);
        assert_eq!((l.cross, l.cross_to), (1.0, None));
        // By hand the movement stops where the hand puts it.
        m.run(Cmd::CrossTo { to: -1.0, sec: 5.0 });
        main(&mut m, 0.5);
        mixer(&mut m, |p| p.cross = 0.3);
        main(&mut m, 0.5);
        assert_eq!(m.live().cross, 0.3);
        assert!(m.live().decks[0].playing && m.live().decks[1].playing);
    }

    #[test]
    fn each_deck_goes_to_its_output_and_the_headphones_hear_before_the_fader() {
        let mut m = two();
        mixer(&mut m, |p| p.prelisten = Some("Phones".into()));
        set(&mut m, 1, |p| {
            p.output = Some("Monitor".into());
            p.volume_db = -60.0;
        });
        m.run(Cmd::Play { decks: vec![0, 1] });
        m.run(Cmd::Prelisten { deck: 1, on: true });
        let phones = play(&mut m, 0.5, &OutKey::Prelisten);
        assert!((pitch(&phones[4800..]) - 1000.0).abs() < 1.0);
        assert!((rms(&phones[4800..]) - LEVEL).abs() < 0.003);
        let monitor = OutKey::Named("Monitor".into());
        assert!(rms(&play(&mut m, 0.2, &monitor)) < 1e-4, "fader down");
        set(&mut m, 1, |p| p.volume_db = 0.0);
        play(&mut m, 0.1, &monitor);
        assert!((pitch(&play(&mut m, 0.3, &monitor)) - 1000.0).abs() < 1.0);
        assert!((pitch(&main(&mut m, 0.3)) - 400.0).abs() < 1.0);
        // The main output chosen by name is still the main output.
        mixer(&mut m, |p| p.output = Some("Monitor".into()));
        main(&mut m, 0.1);
        assert!(rms(&main(&mut m, 0.3)) > LEVEL * 1.3);
    }

    #[test]
    fn private_listening_never_reaches_the_room() {
        let mut m = two();
        mixer(&mut m, |p| p.prelisten = Some("Phones".into()));
        m.run(Cmd::Seek { deck: 0, sec: 2.0 });
        main(&mut m, 0.1);
        m.run(Cmd::Prelisten { deck: 0, on: true });
        let room = main(&mut m, 0.5);
        assert!(room.iter().all(|v| *v == 0.0));
        assert!(rms(&play(&mut m, 0.3, &OutKey::Prelisten)) > 0.1);
        assert!(m.live().decks[0].private);
        // Off: it goes back to where it was.
        m.run(Cmd::Prelisten { deck: 0, on: false });
        assert!(main(&mut m, 0.2).iter().all(|v| *v == 0.0));
        let d = &m.live().decks[0];
        assert!(!d.playing && !d.private && (d.pos - 2.0).abs() < 0.001);
        // Play during the private listening: on air, from the point it was at.
        m.run(Cmd::Prelisten { deck: 0, on: true });
        main(&mut m, 0.5);
        m.run(Cmd::Play { decks: vec![0] });
        let x = main(&mut m, 0.5);
        assert!(rms(&x[4800..]) > 0.15 && worst(&x) < 0.03);
        let d = &m.live().decks[0];
        assert!(d.playing && !d.private && !d.prelisten);
        assert!((d.pos - 2.5).abs() < 0.05, "{}", d.pos);
    }

    #[test]
    fn fades_reach_their_level_in_time_and_can_be_bent() {
        let mut m = two();
        m.run(Cmd::Fade {
            deck: 0,
            to: 1.0,
            sec: 1.0,
            soft: false,
            bend: 0.0,
            then: FadeEnd::Stay,
            start: true,
        });
        let x = main(&mut m, 0.5);
        assert!(rms(&x[..480]) < 0.01, "from silence");
        assert!((m.live().decks[0].level - 0.5).abs() < 0.02);
        main(&mut m, 0.6);
        assert_eq!(m.live().decks[0].level, 1.0);
        assert!(m.live().decks[0].fade.is_none());
        // To a level, and there it stays.
        let fade = |to, then| Cmd::Fade {
            deck: 0,
            to,
            sec: 1.0,
            soft: true,
            bend: 0.0,
            then,
            start: false,
        };
        m.run(fade(0.5, FadeEnd::Stay));
        main(&mut m, 1.2);
        let x = main(&mut m, 0.2);
        assert!((rms(&x) / LEVEL - 0.25).abs() < 0.01);
        m.run(Cmd::FadeCancel { deck: 0 });
        main(&mut m, 0.6);
        // Out, bent on the way: fast first means quieter halfway.
        m.run(fade(0.0, FadeEnd::Pause));
        main(&mut m, 0.5);
        let straight = m.live().decks[0].level;
        m.run(Cmd::FadeEdit {
            deck: 0,
            to: None,
            sec: None,
            soft: None,
            bend: Some(0.8),
        });
        let x = main(&mut m, 0.02);
        assert!(m.live().decks[0].level < straight - 0.1);
        assert!(worst(&x) < 0.02, "bending does not click");
        main(&mut m, 0.7);
        let d = &m.live().decks[0];
        assert!(
            !d.playing && d.level == 1.0 && d.pos > 3.0,
            "paused where it was"
        );
    }

    #[test]
    fn the_curve_of_the_track_is_followed() {
        let mut m = two();
        m.run(Cmd::Envelope {
            deck: 0,
            points: vec![EnvPoint::new(1.0, 1.0), EnvPoint::new(1.2, 0.5)],
        });
        m.run(Cmd::Play { decks: vec![0] });
        let x = main(&mut m, 2.0);
        assert!((rms(&x[4800..43200]) - LEVEL).abs() < 0.002);
        assert!((rms(&x[72000..]) / LEVEL - 0.25).abs() < 0.01);
    }

    #[test]
    fn nothing_clicks_when_the_hands_move() {
        let mut m = two();
        m.run(Cmd::Play { decks: vec![0] });
        let mut x = main(&mut m, 0.2);
        set(&mut m, 0, |p| p.volume_db = -10.0);
        x.extend(main(&mut m, 0.2));
        set(&mut m, 0, |p| p.volume_db = 0.0);
        set(&mut m, 0, |p| p.pan = 0.9);
        x.extend(main(&mut m, 0.2));
        set(&mut m, 0, |p| p.pan = 0.0);
        set(&mut m, 0, |p| p.low = -60.0);
        x.extend(main(&mut m, 0.2));
        set(&mut m, 0, |p| p.low = 0.0);
        set(&mut m, 0, |p| p.sweep = -0.8);
        x.extend(main(&mut m, 0.2));
        set(&mut m, 0, |p| p.sweep = 0.0);
        set(&mut m, 0, |p| p.speed = 1.3);
        x.extend(main(&mut m, 0.2));
        set(&mut m, 0, |p| p.keep_pitch = true);
        x.extend(main(&mut m, 0.2));
        m.run(Cmd::Seek { deck: 0, sec: 5.0 });
        x.extend(main(&mut m, 0.2));
        m.run(Cmd::Pause { decks: vec![0] });
        x.extend(main(&mut m, 0.2));
        m.run(Cmd::Play { decks: vec![0] });
        x.extend(main(&mut m, 0.2));
        mixer(&mut m, |p| p.main_db = -20.0);
        x.extend(main(&mut m, 0.2));
        m.run(Cmd::Unload { deck: 0 });
        x.extend(main(&mut m, 0.2));
        // The tone itself moves by 0.0131 per sample, 0.017 at speed 1.3.
        assert!(worst(&x) < 0.03, "jump of {}", worst(&x));
        assert!(m.live().decks[0].path.is_none());
    }

    #[test]
    fn a_loop_holds_and_lets_go() {
        let mut m = two();
        m.run(Cmd::Play { decks: vec![0] });
        main(&mut m, 2.0);
        m.run(Cmd::LoopLast { deck: 0, sec: 0.5 });
        main(&mut m, 3.0);
        let d = &m.live().decks[0];
        let (a, b) = d.r#loop.unwrap();
        assert!((b - a - 0.5).abs() < 0.001 && (b - 2.0).abs() < 0.05);
        assert!(d.pos >= a - 0.01 && d.pos <= b);
        m.run(Cmd::Loop {
            deck: 0,
            points: None,
        });
        main(&mut m, 1.0);
        assert!(m.live().decks[0].pos > b);
    }

    #[test]
    fn at_the_end_the_deck_goes_back_to_its_start() {
        let mut m = Mixer::new(1, 64);
        let p = wav("end.wav", 48000, 4.0, sine(400.0, 0.25));
        m.run(Cmd::Load {
            deck: 0,
            path: p,
            cue: 1.0,
            at: None,
            out: Some(1.5),
            r#loop: None,
            envelope: vec![],
            points: vec![],
            params: DeckParams::default(),
            play: true,
        });
        wait(&m);
        let x = main(&mut m, 1.0);
        let heard = x.iter().rposition(|v| v.abs() > 0.001).unwrap() as f64 / RATE;
        assert!((heard - 0.5).abs() < 0.02, "{heard}");
        assert!(worst(&x) < 0.02);
        let d = &m.live().decks[0];
        assert!(!d.playing && d.pos == 1.0);
        // The end without OUT.
        let mut m = Mixer::new(1, 64);
        let p = wav("end44.wav", 44100, 1.0, sine(400.0, 0.25));
        m.run(load(0, &p));
        wait(&m);
        m.run(Cmd::Play { decks: vec![0] });
        main(&mut m, 1.2);
        assert!(!m.live().decks[0].playing && !m.active());
    }

    #[test]
    fn pause_all_and_stop_all() {
        let mut m = two();
        m.run(Cmd::Play { decks: vec![0, 1] });
        main(&mut m, 0.5);
        m.run(Cmd::PauseAll);
        main(&mut m, 0.2);
        assert!(m.live().paused_all && !m.active());
        let at = m.live().decks[0].pos;
        m.run(Cmd::PauseAll);
        main(&mut m, 0.5);
        assert!(!m.live().paused_all && m.live().decks[1].playing);
        assert!((m.live().decks[0].pos - at - 0.5).abs() < 0.02);
        mixer(&mut m, |p| p.stop_all_sec = 0.5);
        m.run(Cmd::StopAll { immediate: false });
        let x = main(&mut m, 0.3);
        assert!(rms(&x[12000..]) > 0.005, "it fades");
        main(&mut m, 0.4);
        assert!(!m.active() && m.live().decks[0].pos == 0.0);
        // Stop all while paused by Pause all: nothing resumes later.
        m.run(Cmd::Play { decks: vec![0] });
        main(&mut m, 0.3);
        m.run(Cmd::PauseAll);
        main(&mut m, 0.1);
        m.run(Cmd::StopAll { immediate: true });
        main(&mut m, 0.1);
        assert!(!m.live().paused_all && m.live().decks[0].pos == 0.0);
    }

    #[test]
    fn a_loud_mix_never_breaks() {
        let mut m = Mixer::new(2, 64);
        let p = wav("loud.wav", 48000, 2.0, sine(200.0, 0.95));
        m.run(load(0, &p));
        m.run(load(1, &p));
        wait(&m);
        m.run(Cmd::Play { decks: vec![0, 1] });
        let x = main(&mut m, 1.0);
        assert!(x.iter().all(|v| v.abs() <= 1.0));
        assert!(worst(&x) < 0.06);
    }

    #[test]
    fn a_new_track_takes_the_place_of_one_that_plays() {
        let mut m = two();
        m.run(Cmd::Play { decks: vec![0] });
        main(&mut m, 0.3);
        let p = m.decks[1].loaded.as_ref().unwrap().src.path.clone();
        let mut c = load(0, &p);
        if let Cmd::Load { play, at, .. } = &mut c {
            *play = true;
            *at = Some(3.0);
        }
        m.run(c);
        std::thread::sleep(Duration::from_millis(300));
        let x = main(&mut m, 1.0);
        assert!(worst(&x) < 0.05);
        assert!((pitch(&x[24000..]) - 1000.0).abs() < 1.0);
        assert!(m.live().decks[0].pos > 3.5);
    }

    #[test]
    fn commands_are_read_from_the_interface() {
        let c: Cmd = serde_json::from_value(serde_json::json!({
            "op": "load", "deck": 1, "path": "x.wav", "cue": 1.5, "loop": [2.0, 4.0],
            "envelope": [{ "t": 0, "v": 1, "b": 0.5 }],
            "params": { "volumeDb": -6, "keepPitch": true, "side": "b", "tone": { "lowCut": 300 }, "eqFreqs": [50, 200, 900, 4000, 12000] },
        }))
        .unwrap();
        let Cmd::Load { params, r#loop, .. } = c else {
            panic!()
        };
        assert_eq!(params.side, Side::B);
        assert!(params.keep_pitch && params.speed == 1.0 && params.tone.low_cut == 300.0);
        assert_eq!(r#loop, Some((2.0, 4.0)));
        for op in [
            serde_json::json!({"op": "pauseAll"}),
            serde_json::json!({"op": "stopAll", "immediate": true}),
            serde_json::json!({"op": "crossTo", "to": 1, "sec": 4}),
            serde_json::json!({"op": "fadeEdit", "deck": 0, "bend": 0.2}),
            serde_json::json!({"op": "loopLast", "deck": 0, "sec": 4}),
            serde_json::json!({"op": "loop", "deck": 0, "points": null}),
            serde_json::json!({"op": "mixer", "mixer": {"law": "full", "prelisten": "x"}}),
        ] {
            serde_json::from_value::<Cmd>(op).unwrap();
        }
    }
}
