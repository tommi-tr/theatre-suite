//! What goes on the cable, frame by frame: pure logic, no threads, no clock of its own.
//! The engine thread calls `advance(now)` before every frame and before every command,
//! so fades are computed on time, whatever the frame rate.
//!
//! Layers, from the bottom:
//! 1. **Playback** — the universe as the desk/show set it: `set_universe` (immediate) or
//!    `fade_to` (a transition computed here, mirror of crossfade.ts). Pause/resume/stop act
//!    on the running fade. A new `fade_to` during a fade starts from the current values.
//!    `set_universe` during a fade **ends the fade** and jumps to the given values: the
//!    desk takes the stage (the UI sends the whole universe it wants to see).
//!    Both may carry an **effect** (fx.rs, a dynamic memory): some channels are worked out again at
//!    every frame. A fade goes from what moves to what moves: a fire becoming a still blue keeps
//!    burning while it goes. An effect that is already running (same key) goes on, it does not
//!    start again. `set_universe` without an effect ends the one there was.
//! 2. **Output master**, applied after everything, never recorded: Grand Master (0–255) and
//!    Fade to black scale the channels of the intensity mask; Blackout puts them at 0.
//!    Other channels (positions, gobos, smoke…) are never touched, so moving heads do not
//!    swing. Blackout off gives back what is underneath, which may have kept fading.
//!    value = floor(v × gm/255 × ftb + 0.5).
//! 3. **Test pattern** (Settings → "Prova l'uscita"): while active it replaces the output:
//!    channels 1…N one at a time, each rising gently to `level` and holding, everything else at 0.

use super::fade::{Layout, Transition, UNIVERSE, clean_seconds, crossfade_into};
use super::fx::{Fx, Play, Program, Sound};
use super::pad::PadInput;
use serde::Serialize;

pub type Universe = [u8; UNIVERSE];

/// Seconds each channel of the test pattern stays on, and how long it takes to rise.
pub const TEST_STEP: f64 = 1.5;
pub const TEST_RISE: f64 = 0.5;

/// An effect on stage.
struct Running {
    key: String,
    program: Program,
    /// The moment it started.
    since: f64,
    play: Play,
}

/// Still values, with an effect over some of them.
struct Look {
    base: Box<Universe>,
    fx: Option<Running>,
}

/// What a fade starts from: a look, or a fade that another one interrupted, kept where it was
/// (its effects still move).
enum Source {
    Look(Look),
    Halfway(Box<Mix>),
}

/// Two sources, and how far from one to the other.
struct Mix {
    from: Source,
    to: Look,
    shape_from: Box<Universe>,
    shape_to: Box<Universe>,
    tr: Transition,
    layout: Layout,
    dark_from: Vec<bool>,
    dark_to: Vec<bool>,
    elapsed: f64,
}

struct RunningFade {
    id: u64,
    mix: Mix,
    total: f64,
    paused: bool,
}

/// Fades interrupted one inside the other: beyond this the oldest effects stop where they are.
const MAX_DEPTH: usize = 6;

impl Look {
    fn values(&self, now: f64, sound: &Sound) -> Universe {
        let mut out = *self.base;
        if let Some(fx) = &self.fx {
            fx.program
                .overlay((now - fx.since).max(0.0), sound, &fx.play, &mut out);
        }
        out
    }
}

impl Source {
    fn still(base: Universe) -> Self {
        Source::Look(Look {
            base: Box::new(base),
            fx: None,
        })
    }

    fn values(&self, now: f64, sound: &Sound) -> Universe {
        match self {
            Source::Look(l) => l.values(now, sound),
            Source::Halfway(m) => m.values(now, sound),
        }
    }

    fn effects<'a>(&'a self, out: &mut Vec<&'a Running>) {
        match self {
            Source::Look(l) => out.extend(&l.fx),
            Source::Halfway(m) => m.effects(out),
        }
    }

    fn each_effect(&mut self, f: &mut impl FnMut(&mut Running)) {
        match self {
            Source::Look(l) => l.fx.iter_mut().for_each(f),
            Source::Halfway(m) => m.each_effect(f),
        }
    }

    fn depth(&self) -> usize {
        match self {
            Source::Look(_) => 0,
            Source::Halfway(m) => 1 + m.from.depth(),
        }
    }
}

impl Mix {
    fn values(&self, now: f64, sound: &Sound) -> Universe {
        let mut out = [0u8; UNIVERSE];
        crossfade_into(
            &self.from.values(now, sound),
            &self.to.values(now, sound),
            (&self.shape_from[..], &self.shape_to[..]),
            self.elapsed,
            &self.tr,
            &self.layout,
            &self.dark_from,
            &self.dark_to,
            &mut out,
        );
        out
    }

    fn effects<'a>(&'a self, out: &mut Vec<&'a Running>) {
        self.from.effects(out);
        out.extend(&self.to.fx);
    }

    fn each_effect(&mut self, f: &mut impl FnMut(&mut Running)) {
        self.from.each_effect(f);
        self.to.fx.iter_mut().for_each(f);
    }

    /// Kept where it is; still values if nothing moves in it.
    fn halfway(self, now: f64, sound: &Sound) -> Source {
        let mut fx = Vec::new();
        self.effects(&mut fx);
        if fx.is_empty() || self.from.depth() >= MAX_DEPTH {
            Source::still(self.values(now, sound))
        } else {
            Source::Halfway(Box::new(self))
        }
    }
}

struct TestPattern {
    channels: usize,
    level: u8,
    t: f64,
}

/// Progress of the running fade, of the output master and of the test (for the UI).
#[derive(Clone, Debug, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FadeState {
    /// Id of the running fade (as returned by `fade_to`), or of the last one.
    pub id: u64,
    pub active: bool,
    pub paused: bool,
    /// 0–1.
    pub progress: f64,
    pub elapsed: f64,
    pub total: f64,
    /// Id of the last fade that reached its end (0 = none yet).
    pub done_id: u64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MasterState {
    pub blackout: bool,
    pub grand_master: u8,
    /// 1 = full, 0 = black.
    pub ftb_level: f64,
    /// Where the Fade to black is going: 0 = to black, 1 = released.
    pub ftb_target: f64,
}

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TestState {
    /// 1-based channel being raised.
    pub channel: usize,
    pub of: usize,
}

pub struct Core {
    /// What is on stage, or was when the running fade started.
    playback: Source,
    sound: Sound,
    pad: PadInput,
    fade: Option<RunningFade>,
    last_fade_id: u64,
    done_id: u64,
    mask: Box<[bool; UNIVERSE]>,
    grand_master: u8,
    blackout: bool,
    ftb_level: f64,
    ftb_target: f64,
    /// Change of `ftb_level` per second (positive).
    ftb_rate: f64,
    test: Option<TestPattern>,
    now: Option<f64>,
}

impl Default for Core {
    fn default() -> Self {
        Self::new()
    }
}

impl Core {
    pub fn new() -> Self {
        Core {
            playback: Source::still([0; UNIVERSE]),
            sound: Sound::default(),
            pad: PadInput::default(),
            fade: None,
            last_fade_id: 0,
            done_id: 0,
            // Until the interface says which channels are intensity, all are: Blackout means black.
            mask: Box::new([true; UNIVERSE]),
            grand_master: 255,
            blackout: false,
            ftb_level: 1.0,
            ftb_target: 1.0,
            ftb_rate: 0.0,
            test: None,
            now: None,
        }
    }

    /// Moves time to `now` (seconds, monotonic). Time never goes back.
    pub fn advance(&mut self, now: f64) {
        let dt = match self.now {
            Some(prev) if now > prev => now - prev,
            Some(_) => 0.0,
            None => 0.0,
        };
        if self.now.is_none_or(|p| now > p) {
            self.now = Some(now);
        }
        if dt <= 0.0 {
            self.finish_fade_if_done();
            return;
        }
        if let Some(f) = self.fade.as_mut()
            && !f.paused
        {
            f.mix.elapsed += dt;
        }
        self.finish_fade_if_done();
        let sound = self.sound;
        self.each_effect(&mut |r| r.play.advance(&r.program, r.since, now, &sound));
        if self.ftb_level != self.ftb_target {
            let step = self.ftb_rate * dt;
            self.ftb_level = if self.ftb_level < self.ftb_target {
                (self.ftb_level + step).min(self.ftb_target)
            } else {
                (self.ftb_level - step).max(self.ftb_target)
            };
        }
        if let Some(tp) = self.test.as_mut() {
            tp.t += dt;
        }
    }

    fn finish_fade_if_done(&mut self) {
        if let Some(f) = &self.fade
            && f.mix.elapsed >= f.total
        {
            let f = self.fade.take().expect("fade");
            self.playback = Source::Look(f.mix.to);
            self.done_id = f.id;
        }
    }

    /// Seconds, for the effects.
    fn clock(&self) -> f64 {
        self.now.unwrap_or(0.0)
    }

    /// The playback layer now (a running fade and the effects included), before the output master.
    pub fn playback_now(&self) -> Universe {
        match &self.fade {
            None => self.playback.values(self.clock(), &self.sound),
            Some(f) => f.mix.values(self.clock(), &self.sound),
        }
    }

    /// The frame that goes on the cable now.
    pub fn frame(&self) -> Universe {
        self.frame_over(&self.playback_now())
    }

    /// The same, when the playback layer (`playback_now`) is already known.
    pub fn frame_over(&self, under: &Universe) -> Universe {
        if let Some(tp) = &self.test {
            return test_frame(tp);
        }
        let mut out = *under;
        let factor = (self.grand_master as f64 / 255.0) * self.ftb_level;
        if factor >= 1.0 && !self.blackout {
            return out;
        }
        for (v, &m) in out.iter_mut().zip(self.mask.iter()) {
            if m {
                *v = if self.blackout {
                    0
                } else {
                    (*v as f64 * factor + 0.5).floor().clamp(0.0, 255.0) as u8
                };
            }
        }
        out
    }

    // ---------------- Effects ----------------

    fn effects(&self) -> Vec<&Running> {
        let mut out = Vec::new();
        match &self.fade {
            None => self.playback.effects(&mut out),
            Some(f) => f.mix.effects(&mut out),
        }
        out
    }

    fn each_effect(&mut self, f: &mut impl FnMut(&mut Running)) {
        match &mut self.fade {
            None => self.playback.each_effect(f),
            Some(fade) => fade.mix.each_effect(f),
        }
    }

    /// The controller did something: every effect on stage that uses it knows.
    pub fn set_pad(&mut self, pad: PadInput) {
        self.pad = pad;
        self.each_effect(&mut |r| r.play.set(pad));
    }

    /// Is some effect on stage listening to the sound?
    pub fn listens(&self) -> bool {
        self.effects().iter().any(|r| r.program.sound)
    }

    pub fn set_sound(&mut self, sound: Sound) {
        self.sound = sound;
    }

    /// An effect that goes on if it is already there, or starts at `start`.
    fn running(&self, fx: Option<Fx>, start: f64) -> Option<Running> {
        let fx = fx.filter(|f| !f.program.outs.is_empty() && f.program.check().is_ok())?;
        let before = self.effects();
        let same = before.iter().rev().find(|r| !fx.restart && r.key == fx.key);
        let (since, play) = match same {
            Some(r) => {
                let mut play = r.play.clone();
                play.go_on(&fx.program);
                (r.since, play)
            }
            None => (start, Play::new(&fx.program, self.clock(), self.pad)),
        };
        Some(Running {
            key: fx.key,
            program: fx.program,
            since,
            play,
        })
    }

    // ---------------- Playback ----------------

    /// Immediate values (the desk). Ends a running fade where it is and replaces everything.
    pub fn set_universe(&mut self, values: &[u8], fx: Option<Fx>) {
        let fx = self.running(fx, self.clock());
        // An interrupted fade is not "done": done_id stays on the last completed one.
        self.fade = None;
        let mut u = [0u8; UNIVERSE];
        let n = values.len().min(UNIVERSE);
        u[..n].copy_from_slice(&values[..n]);
        self.playback = Source::Look(Look {
            base: Box::new(u),
            fx,
        });
    }

    /// Starts a transition from the current values to `target`; returns its id.
    pub fn fade_to(
        &mut self,
        target: &[u8],
        tr: Transition,
        layout: Layout,
        id: u64,
        fx: Option<Fx>,
    ) -> u64 {
        let now = self.clock();
        // The effect starts when its light begins to come up.
        let fx = self.running(fx, now + clean_seconds(tr.delay));
        let mut base = Box::new([0u8; UNIVERSE]);
        let n = target.len().min(UNIVERSE);
        base[..n].copy_from_slice(&target[..n]);
        let mut shape_from = Box::new(self.playback_now());
        let mut shape_to = base.clone();
        // What moves by itself is never "at 0" nor "the same as before" (see `crossfade_into`): going
        // to an effect takes the fade in, leaving one for the dark takes the fade out.
        for r in self.effects() {
            for o in &r.program.outs {
                shape_from[o.ch as usize] = 1;
            }
        }
        if let Some(r) = &fx {
            for o in &r.program.outs {
                shape_from[o.ch as usize] = shape_from[o.ch as usize].min(254);
                shape_to[o.ch as usize] = 255;
            }
        }
        let from = match self.fade.take() {
            Some(f) => f.mix.halfway(now, &self.sound),
            None => std::mem::replace(&mut self.playback, Source::still([0; UNIVERSE])),
        };
        let id = if id == 0 { self.last_fade_id + 1 } else { id };
        self.last_fade_id = self.last_fade_id.max(id);
        self.fade = Some(RunningFade {
            id,
            total: tr.duration(),
            paused: false,
            mix: Mix {
                from,
                to: Look { base, fx },
                dark_from: layout.dark_heads(&shape_from[..]),
                dark_to: layout.dark_heads(&shape_to[..]),
                shape_from,
                shape_to,
                tr,
                layout,
                elapsed: 0.0,
            },
        });
        self.finish_fade_if_done();
        id
    }

    pub fn pause(&mut self) {
        if let Some(f) = self.fade.as_mut() {
            f.paused = true;
        }
    }

    pub fn resume(&mut self) {
        if let Some(f) = self.fade.as_mut() {
            f.paused = false;
        }
    }

    /// Stops the running fade where it is (the values stay; effects keep moving).
    pub fn stop_fade(&mut self) {
        if let Some(f) = self.fade.take() {
            self.playback = f.mix.halfway(self.now.unwrap_or(0.0), &self.sound);
        }
    }

    // ---------------- Output master ----------------

    pub fn set_blackout(&mut self, on: bool) {
        self.blackout = on;
    }

    /// Fades the intensity channels to black in `seconds` (0 = at once).
    pub fn fade_to_black(&mut self, seconds: f64) {
        self.ftb_to(0.0, seconds);
    }

    /// Brings the intensity back from a Fade to black in `seconds` (0 = at once).
    pub fn release_black(&mut self, seconds: f64) {
        self.ftb_to(1.0, seconds);
    }

    /// The time asked is the time taken, from wherever the level is now (a release from half
    /// way takes the whole `seconds`, not half of them).
    fn ftb_to(&mut self, target: f64, seconds: f64) {
        self.ftb_target = target;
        let seconds = clean_seconds(seconds);
        if seconds <= 0.0 {
            self.ftb_level = target;
            self.ftb_rate = 0.0;
        } else {
            self.ftb_rate = (target - self.ftb_level).abs() / seconds;
        }
    }

    pub fn set_grand_master(&mut self, level: u8) {
        self.grand_master = level;
    }

    /// Which channels the output master scales (1 = intensity). Missing entries = not intensity.
    pub fn set_intensity_mask(&mut self, mask: &[u8]) {
        for (i, m) in self.mask.iter_mut().enumerate() {
            *m = mask.get(i).is_some_and(|&v| v != 0);
        }
    }

    // ---------------- Test pattern ----------------

    pub fn start_test(&mut self, channels: usize, level: u8) {
        self.test = Some(TestPattern {
            channels: channels.clamp(1, UNIVERSE),
            level,
            t: 0.0,
        });
    }

    pub fn stop_test(&mut self) {
        self.test = None;
    }

    // ---------------- Restart after an internal error ----------------

    /// Which channels the output master scales now.
    pub fn intensity_mask(&self) -> [bool; UNIVERSE] {
        *self.mask
    }

    /// A fresh core that carries on from a known state: the playback values (no fade), the
    /// output master and the intensity mask. Used when the engine thread is restarted.
    pub fn restored(playback: &Universe, master: &MasterState, mask: [bool; UNIVERSE]) -> Self {
        let mut c = Core::new();
        c.playback = Source::still(*playback);
        *c.mask = mask;
        c.grand_master = master.grand_master;
        c.blackout = master.blackout;
        c.ftb_level = master.ftb_level.clamp(0.0, 1.0);
        c.ftb_target = c.ftb_level;
        c
    }

    // ---------------- State for the UI ----------------

    pub fn fade_state(&self) -> FadeState {
        match &self.fade {
            Some(f) => FadeState {
                id: f.id,
                active: true,
                paused: f.paused,
                progress: if f.total > 0.0 {
                    (f.mix.elapsed / f.total).clamp(0.0, 1.0)
                } else {
                    1.0
                },
                elapsed: f.mix.elapsed.min(f.total),
                total: f.total,
                done_id: self.done_id,
            },
            None => FadeState {
                id: self.last_fade_id,
                active: false,
                paused: false,
                progress: if self.done_id > 0 { 1.0 } else { 0.0 },
                elapsed: 0.0,
                total: 0.0,
                done_id: self.done_id,
            },
        }
    }

    pub fn master_state(&self) -> MasterState {
        MasterState {
            blackout: self.blackout,
            grand_master: self.grand_master,
            ftb_level: self.ftb_level,
            ftb_target: self.ftb_target,
        }
    }

    pub fn test_state(&self) -> Option<TestState> {
        self.test.as_ref().map(|tp| TestState {
            channel: test_channel(tp) + 1,
            of: tp.channels,
        })
    }
}

fn test_channel(tp: &TestPattern) -> usize {
    ((tp.t / TEST_STEP).floor() as usize) % tp.channels
}

fn test_frame(tp: &TestPattern) -> Universe {
    let mut out = [0u8; UNIVERSE];
    let ch = test_channel(tp);
    let within = tp.t % TEST_STEP;
    let k = (within / TEST_RISE).min(1.0);
    out[ch] = (tp.level as f64 * k + 0.5).floor() as u8;
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn uni(pairs: &[(usize, u8)]) -> Vec<u8> {
        let mut u = vec![0u8; UNIVERSE];
        for &(i, v) in pairs {
            u[i] = v;
        }
        u
    }

    fn tr(fade_in: f64, fade_out: f64) -> Transition {
        Transition {
            fade_in,
            fade_out,
            delay: 0.0,
            move_in_dark: false,
        }
    }

    #[test]
    fn nothing_moves_before_time_passes_and_the_fade_ends_on_the_target() {
        let mut c = Core::new();
        c.advance(0.0);
        let id = c.fade_to(
            &uni(&[(0, 200)]),
            tr(2.0, 2.0),
            Layout::all_intensity(UNIVERSE),
            0,
            None,
        );
        assert_eq!(id, 1);
        assert_eq!(c.frame()[0], 0);
        c.advance(1.0);
        assert_eq!(c.frame()[0], 100);
        assert!(c.fade_state().active);
        c.advance(2.5);
        assert_eq!(c.frame()[0], 200);
        let s = c.fade_state();
        assert!(!s.active);
        assert_eq!(s.done_id, 1);
    }

    #[test]
    fn pause_and_resume_stop_the_clock_of_the_fade() {
        let mut c = Core::new();
        c.advance(10.0);
        c.fade_to(
            &uni(&[(0, 200)]),
            tr(4.0, 4.0),
            Layout::all_intensity(UNIVERSE),
            7,
            None,
        );
        c.advance(11.0);
        assert_eq!(c.frame()[0], 50);
        c.pause();
        c.advance(20.0);
        assert_eq!(c.frame()[0], 50);
        assert!(c.fade_state().paused);
        assert_eq!(c.fade_state().elapsed, 1.0);
        c.resume();
        c.advance(21.0);
        assert_eq!(c.frame()[0], 100);
        c.advance(23.0);
        assert_eq!(c.frame()[0], 200);
        assert_eq!(c.fade_state().done_id, 7);
    }

    #[test]
    fn a_new_fade_during_a_fade_starts_from_the_current_values() {
        let mut c = Core::new();
        c.advance(0.0);
        c.fade_to(
            &uni(&[(0, 200)]),
            tr(2.0, 2.0),
            Layout::all_intensity(UNIVERSE),
            0,
            None,
        );
        c.advance(1.0);
        assert_eq!(c.frame()[0], 100);
        // "Indietro": back to 0 in 1 s, smoothly from 100.
        let id = c.fade_to(
            &uni(&[]),
            tr(1.0, 1.0),
            Layout::all_intensity(UNIVERSE),
            0,
            None,
        );
        assert_eq!(id, 2);
        assert_eq!(c.frame()[0], 100);
        c.advance(1.5);
        assert_eq!(c.frame()[0], 50);
        c.advance(2.0);
        assert_eq!(c.frame()[0], 0);
    }

    #[test]
    fn set_universe_during_a_fade_ends_the_fade_and_jumps() {
        let mut c = Core::new();
        c.advance(0.0);
        c.fade_to(
            &uni(&[(0, 200), (1, 200)]),
            tr(2.0, 2.0),
            Layout::all_intensity(UNIVERSE),
            0,
            None,
        );
        c.advance(1.0);
        c.set_universe(&uni(&[(1, 30)]), None);
        assert!(!c.fade_state().active);
        assert_eq!(c.fade_state().done_id, 0, "an interrupted fade is not done");
        c.advance(5.0);
        assert_eq!(&c.frame()[..2], &[0, 30]);
    }

    #[test]
    fn stop_fade_keeps_the_values_where_they_are() {
        let mut c = Core::new();
        c.advance(0.0);
        c.fade_to(
            &uni(&[(0, 200)]),
            tr(2.0, 2.0),
            Layout::all_intensity(UNIVERSE),
            0,
            None,
        );
        c.advance(0.5);
        c.stop_fade();
        c.advance(9.0);
        assert_eq!(c.frame()[0], 50);
        assert!(!c.fade_state().active);
    }

    #[test]
    fn blackout_is_reversible_while_the_fade_continues_underneath() {
        let mut c = Core::new();
        c.advance(0.0);
        c.fade_to(
            &uni(&[(0, 200)]),
            tr(4.0, 4.0),
            Layout::all_intensity(UNIVERSE),
            0,
            None,
        );
        c.advance(1.0);
        c.set_blackout(true);
        assert_eq!(c.frame()[0], 0);
        assert_eq!(c.playback_now()[0], 50);
        c.advance(3.0);
        assert_eq!(c.frame()[0], 0);
        c.set_blackout(false);
        assert_eq!(
            c.frame()[0],
            150,
            "back to what is underneath, which kept fading"
        );
    }

    #[test]
    fn blackout_leaves_the_channels_outside_the_intensity_mask_alone() {
        let mut c = Core::new();
        c.set_universe(&uni(&[(0, 255), (1, 77)]), None);
        c.set_intensity_mask(&uni(&[(0, 1)]));
        c.set_blackout(true);
        assert_eq!(&c.frame()[..2], &[0, 77]);
    }

    #[test]
    fn fade_to_black_and_its_release() {
        let mut c = Core::new();
        c.advance(0.0);
        c.set_universe(&uni(&[(0, 200), (1, 90)]), None);
        c.set_intensity_mask(&uni(&[(0, 1)]));
        c.fade_to_black(2.0);
        c.advance(1.0);
        assert_eq!(&c.frame()[..2], &[100, 90]);
        c.advance(2.0);
        assert_eq!(&c.frame()[..2], &[0, 90]);
        assert_eq!(c.master_state().ftb_level, 0.0);
        c.release_black(1.0);
        c.advance(2.5);
        assert_eq!(c.frame()[0], 100);
        c.advance(3.0);
        assert_eq!(c.frame()[0], 200);
        c.fade_to_black(0.0);
        assert_eq!(c.frame()[0], 0);
        c.release_black(0.0);
        assert_eq!(c.frame()[0], 200);
    }

    #[test]
    fn grand_master_scales_only_the_intensity_mask() {
        let mut c = Core::new();
        c.set_universe(&uni(&[(0, 200), (1, 200), (2, 255)]), None);
        c.set_intensity_mask(&uni(&[(0, 1), (2, 1)]));
        c.set_grand_master(128);
        // floor(200 × 128/255 + 0.5) = floor(100.39… + 0.5) = 100; 255 × 128/255 = 128.
        assert_eq!(&c.frame()[..3], &[100, 200, 128]);
        c.set_grand_master(0);
        assert_eq!(&c.frame()[..3], &[0, 200, 0]);
        c.set_grand_master(255);
        assert_eq!(&c.frame()[..3], &[200, 200, 255]);
    }

    /// Sparse `[[channel, value], …]` → values (at least 512, longer if a channel is beyond).
    fn sparse(v: &serde_json::Value) -> Vec<u8> {
        let pairs = v.as_array().expect("pairs");
        let len = pairs
            .iter()
            .map(|p| p[0].as_u64().unwrap() as usize + 1)
            .max()
            .unwrap_or(0)
            .max(UNIVERSE);
        let mut out = vec![0u8; len];
        for p in pairs {
            out[p[0].as_u64().unwrap() as usize] = p[1].as_u64().unwrap() as u8;
        }
        out
    }

    /// The vectors shared with the browser simulator (apps/granvelo/src/lib/dmxSim.test.ts runs the same file).
    #[test]
    fn shared_vectors_agree_with_the_browser_simulator() {
        let v: serde_json::Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../apps/granvelo/src/model/engineVectors.json"
        )))
        .unwrap();
        let cases = v["cases"].as_array().unwrap();
        assert!(cases.len() >= 10);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let mut c = Core::new();
            for step in case["steps"].as_array().unwrap() {
                let t = step["t"].as_f64().unwrap();
                c.advance(t);
                let fx: Option<Fx> = serde_json::from_value(step["fx"].clone()).unwrap();
                if !step["sound"].is_null() {
                    c.set_sound(serde_json::from_value(step["sound"].clone()).unwrap());
                }
                if !step["pad"].is_null() {
                    c.set_pad(serde_json::from_value(step["pad"].clone()).unwrap());
                }
                if let Some(d) = step["do"].as_str() {
                    match d {
                        "setUniverse" => c.set_universe(&sparse(&step["values"]), fx),
                        "fadeTo" => {
                            let tr: Transition =
                                serde_json::from_value(step["transition"].clone()).unwrap();
                            let layout = if step["layout"] == "all" {
                                Layout::all_intensity(UNIVERSE)
                            } else {
                                serde_json::from_value(step["layout"].clone()).unwrap()
                            };
                            c.fade_to(&sparse(&step["target"]), tr, layout, 0, fx);
                        }
                        "pause" => c.pause(),
                        "resume" => c.resume(),
                        "stopFade" => c.stop_fade(),
                        "blackout" => c.set_blackout(step["on"].as_bool().unwrap()),
                        "fadeToBlack" => c.fade_to_black(step["seconds"].as_f64().unwrap()),
                        "releaseBlack" => c.release_black(step["seconds"].as_f64().unwrap()),
                        "grandMaster" => {
                            if let Some(mask) = step["mask"].as_array() {
                                let mut m = vec![0u8; UNIVERSE];
                                for ch in mask {
                                    m[ch.as_u64().unwrap() as usize] = 1;
                                }
                                c.set_intensity_mask(&m);
                            }
                            c.set_grand_master(step["level"].as_u64().unwrap() as u8);
                        }
                        "test" => c.start_test(
                            step["channels"].as_u64().unwrap() as usize,
                            step["level"].as_u64().unwrap() as u8,
                        ),
                        "stopTest" => c.stop_test(),
                        other => panic!("{name}: unknown command {other}"),
                    }
                }
                let frame = c.frame();
                for (key, values) in [("expect", frame), ("under", c.playback_now())] {
                    if let Some(pairs) = step[key].as_array() {
                        for p in pairs {
                            let ch = p[0].as_u64().unwrap() as usize;
                            assert_eq!(
                                values[ch] as u64,
                                p[1].as_u64().unwrap(),
                                "{name}: t = {t}, {key} channel {ch}"
                            );
                        }
                    }
                }
                if let Some(active) = step["fade"].as_bool() {
                    assert_eq!(
                        c.fade_state().active,
                        active,
                        "{name}: t = {t}, fade running"
                    );
                }
            }
        }
    }

    #[test]
    fn a_reversed_fade_to_black_takes_the_time_asked_from_where_it_is() {
        let mut c = Core::new();
        c.advance(0.0);
        c.set_universe(&uni(&[(0, 200)]), None);
        c.fade_to_black(2.0);
        c.advance(1.0);
        assert_eq!(c.frame()[0], 100);
        c.release_black(2.0);
        c.advance(2.0);
        assert_eq!(c.frame()[0], 150);
        c.advance(3.0);
        assert_eq!(c.frame()[0], 200);
        assert_eq!(c.master_state().ftb_level, 1.0);
        c.fade_to_black(f64::NAN);
        assert_eq!(c.frame()[0], 0, "NaN counts as 0 s: at once");
    }

    #[test]
    fn a_restored_core_carries_on_with_the_values_and_the_masters() {
        let mut c = Core::new();
        c.set_universe(&uni(&[(0, 200), (1, 50)]), None);
        c.set_intensity_mask(&uni(&[(0, 1)]));
        c.set_grand_master(128);
        let r = Core::restored(&c.playback_now(), &c.master_state(), c.intensity_mask());
        assert_eq!(r.frame(), c.frame());
    }

    #[test]
    fn the_test_pattern_raises_one_channel_at_a_time_and_stops() {
        let mut c = Core::new();
        c.advance(0.0);
        c.set_universe(&uni(&[(5, 99)]), None);
        c.start_test(3, 128);
        assert_eq!(c.frame().iter().filter(|&&v| v > 0).count(), 0);
        c.advance(TEST_RISE);
        let f = c.frame();
        assert_eq!(f[0], 128);
        assert_eq!(f.iter().filter(|&&v| v > 0).count(), 1);
        assert_eq!(c.test_state(), Some(TestState { channel: 1, of: 3 }));
        c.advance(TEST_STEP + TEST_RISE);
        assert_eq!(c.frame()[1], 128);
        assert_eq!(c.frame()[0], 0);
        c.advance(3.0 * TEST_STEP + TEST_RISE);
        assert_eq!(
            c.test_state().unwrap().channel,
            1,
            "it starts again from the first channel"
        );
        c.stop_test();
        assert_eq!(c.frame()[5], 99);
        assert_eq!(c.test_state(), None);
    }
}
