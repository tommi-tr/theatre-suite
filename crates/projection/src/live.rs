//! A presentation shown by PowerPoint itself (animations, videos and links included), on the output screen and
//! driven by the GO: next, previous, go to slide n, with the state read back after every command.
//!
//! One hidden PowerShell process talks to PowerPoint (COM) while a presentation is live: one JSON line in, one JSON
//! line out. The presentation is opened read-only with macros off and closed at the end; PowerPoint itself is closed
//! only if this module started it. Windows only: elsewhere every command answers `windows-only`.
//!
//! Platform seam: the functions `start`, `command`, `stop` of the inner module.

use serde::{Deserialize, Serialize};

/// Where the slide show goes, in physical pixels.
#[derive(Debug, Clone, Copy, Serialize, Deserialize, PartialEq)]
pub struct Area {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
}

/// The state of the slide show after a command.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Status {
    /// The slide show is on.
    pub running: bool,
    /// The slide on screen, from 1.
    pub slide: u32,
    pub count: u32,
    /// Past the last slide.
    pub done: bool,
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Op {
    Next,
    Previous,
    Goto(u32),
    /// PowerPoint's own black screen, on or off.
    Black(bool),
    Status,
}

#[cfg(windows)]
mod imp {
    use super::*;
    use std::io::{BufRead, BufReader, Write};
    use std::process::{Child, ChildStdin, Stdio};
    use std::sync::Mutex;
    use std::sync::mpsc::{self, Receiver};
    use std::time::Duration;

    use serde_json::{Value, json};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::WindowsAndMessaging::{
        HWND_TOP, SWP_NOACTIVATE, SWP_SHOWWINDOW, SetWindowPos,
    };

    const SCRIPT: &str = r#"
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding($false)
function Reply($o) { [Console]::Out.WriteLine(($o | ConvertTo-Json -Compress)); [Console]::Out.Flush() }
$running = @(Get-Process POWERPNT -ErrorAction SilentlyContinue).Count -gt 0
$app = $null; $p = $null
function Get-Window { try { return $p.SlideShowWindow } catch { return $null } }
function Get-State {
  $o = @{ ok = $true; running = $false; slide = 0; count = 0; done = $false; hwnd = 0 }
  try { $o.count = [int]$p.Slides.Count } catch {}
  $w = Get-Window
  if ($w -ne $null) {
    try { $o.running = $true; $o.hwnd = [long]$w.HWND; $o.done = ([int]$w.View.State -eq 5) } catch { $o.running = $false }
    if (-not $o.done) { try { $o.slide = [int]$w.View.Slide.SlideIndex } catch {} }
  }
  return $o
}
function Close-All {
  $w = Get-Window
  if ($w -ne $null) { try { $w.View.Exit() } catch {} }
  if ($script:p -ne $null) { try { $script:p.Saved = -1; $script:p.Close() } catch {}; $script:p = $null }
  if ($script:app -ne $null -and -not $script:running) { try { if ($script:app.Presentations.Count -eq 0) { $script:app.Quit() } } catch {} }
}
Reply @{ ok = $true }
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  try {
    $cmd = $line | ConvertFrom-Json
    if ($cmd.op -eq 'quit') { break }
    if ($cmd.op -eq 'start') {
      if ($app -eq $null) { $app = New-Object -ComObject PowerPoint.Application }
      if ($p -eq $null) {
        $security = $app.AutomationSecurity; $app.AutomationSecurity = 3
        try { $p = $app.Presentations.Open([string]$cmd.path, -1, 0, 0) } finally { $app.AutomationSecurity = $security }
      }
      $s = $p.SlideShowSettings
      $s.ShowType = 1
      try { $s.ShowPresenterView = 0 } catch {}
      if ([int]$cmd.slide -gt 1) { $s.RangeType = 2; $s.StartingSlide = [int]$cmd.slide; $s.EndingSlide = $p.Slides.Count } else { $s.RangeType = 1 }
      $s.Run() | Out-Null
      Reply (Get-State); continue
    }
    $w = Get-Window
    if ($w -eq $null) { Reply (Get-State); continue }
    if ($cmd.op -eq 'next') { if ([int]$w.View.State -ne 5) { $w.View.Next() } }
    elseif ($cmd.op -eq 'previous') { $w.View.Previous() }
    elseif ($cmd.op -eq 'goto') { $w.View.GotoSlide([int]$cmd.slide) }
    elseif ($cmd.op -eq 'black') { if ([int]$w.View.State -ne 5) { $w.View.State = 3 } }
    elseif ($cmd.op -eq 'unblack') { if ([int]$w.View.State -eq 3) { $w.View.State = 1 } }
    Reply (Get-State)
  } catch {
    Reply @{ ok = $false; error = 'failed'; detail = [string]$_.Exception.Message }
  }
}
Close-All
"#;

    struct Helper {
        child: Child,
        stdin: ChildStdin,
        lines: Receiver<String>,
    }

    #[derive(Default)]
    pub struct Live(Mutex<Option<Helper>>);

    fn request(h: &mut Helper, cmd: &Value, timeout: u64) -> Result<Value, String> {
        while h.lines.try_recv().is_ok() {}
        writeln!(h.stdin, "{cmd}")
            .and_then(|_| h.stdin.flush())
            .map_err(|_| "ended".to_string())?;
        let answer = h
            .lines
            .recv_timeout(Duration::from_secs(timeout))
            .map_err(|e| {
                if e == mpsc::RecvTimeoutError::Timeout {
                    "timeout"
                } else {
                    "ended"
                }
                .to_string()
            })?;
        let v: Value =
            serde_json::from_str(&answer).map_err(|_| "failed: bad answer".to_string())?;
        if v["ok"] == true {
            Ok(v)
        } else {
            Err(format!(
                "failed: {}",
                v["detail"].as_str().unwrap_or_default()
            ))
        }
    }

    fn status(v: &Value) -> Status {
        serde_json::from_value(v.clone()).unwrap_or_default()
    }

    fn launch() -> Result<Helper, String> {
        let mut child = crate::slides::powerpoint::powershell(SCRIPT)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("failed: {e}"))?;
        let stdin = child.stdin.take().ok_or("failed")?;
        let stdout = child.stdout.take().ok_or("failed")?;
        let (tx, lines) = mpsc::channel();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                if tx.send(line).is_err() {
                    break;
                }
            }
        });
        let mut h = Helper {
            child,
            stdin,
            lines,
        };
        if h.lines.recv_timeout(Duration::from_secs(20)).is_err() {
            let _ = h.child.kill();
            let _ = h.child.wait();
            return Err("timeout".into());
        }
        Ok(h)
    }

    impl Live {
        pub fn start(&self, path: &str, slide: u32, area: Option<Area>) -> Result<Status, String> {
            let mut guard = self.0.lock().map_err(|_| "busy")?;
            if let Some(old) = guard.take() {
                end(old);
            }
            let mut h = launch()?;
            let v = match request(
                &mut h,
                &json!({ "op": "start", "path": path, "slide": slide }),
                60,
            ) {
                Ok(v) => v,
                Err(e) => {
                    end(h);
                    return Err(e);
                }
            };
            if let (Some(a), Some(hwnd)) = (area, v["hwnd"].as_i64().filter(|h| *h != 0)) {
                // SAFETY: a window handle of another process; a wrong one only makes the call fail.
                unsafe {
                    let _ = SetWindowPos(
                        HWND(hwnd as *mut _),
                        Some(HWND_TOP),
                        a.x,
                        a.y,
                        a.width as i32,
                        a.height as i32,
                        SWP_NOACTIVATE | SWP_SHOWWINDOW,
                    );
                }
            }
            *guard = Some(h);
            Ok(status(&v))
        }

        pub fn command(&self, op: Op) -> Result<Status, String> {
            let mut guard = self.0.lock().map_err(|_| "busy")?;
            let h = guard.as_mut().ok_or("not-started")?;
            let cmd = match op {
                Op::Next => json!({ "op": "next" }),
                Op::Previous => json!({ "op": "previous" }),
                Op::Goto(n) => json!({ "op": "goto", "slide": n }),
                Op::Black(on) => json!({ "op": if on { "black" } else { "unblack" } }),
                Op::Status => json!({ "op": "status" }),
            };
            let r = request(h, &cmd, 10).map(|v| status(&v));
            if matches!(&r, Err(e) if e == "ended") {
                *guard = None;
            }
            r
        }

        pub fn stop(&self) {
            if let Some(h) = self.0.lock().ok().and_then(|mut g| g.take()) {
                end(h);
            }
        }
    }

    /// Asks the helper to close the presentation; a helper that does not answer within 5 s is stopped.
    fn end(mut h: Helper) {
        let _ = writeln!(h.stdin, r#"{{"op":"quit"}}"#);
        let _ = h.stdin.flush();
        drop(h.stdin);
        for _ in 0..50 {
            if matches!(h.child.try_wait(), Ok(Some(_))) {
                return;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        let _ = h.child.kill();
        let _ = h.child.wait();
    }
}

#[cfg(not(windows))]
mod imp {
    use super::*;

    #[derive(Default)]
    pub struct Live;

    impl Live {
        pub fn start(
            &self,
            _path: &str,
            _slide: u32,
            _area: Option<Area>,
        ) -> Result<Status, String> {
            Err("windows-only".into())
        }
        pub fn command(&self, _op: Op) -> Result<Status, String> {
            Err("windows-only".into())
        }
        pub fn stop(&self) {}
    }
}

pub use imp::Live;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn status_reads_what_the_helper_answers() {
        let s: Status = serde_json::from_str(
            r#"{"ok":true,"running":true,"slide":3,"count":9,"done":false,"hwnd":1234}"#,
        )
        .unwrap();
        assert_eq!(
            s,
            Status {
                running: true,
                slide: 3,
                count: 9,
                done: false
            }
        );
    }

    #[test]
    #[cfg(not(windows))]
    fn says_windows_only_elsewhere() {
        let l = Live::default();
        assert_eq!(l.start("a.pptx", 1, None).unwrap_err(), "windows-only");
        assert_eq!(l.command(Op::Next).unwrap_err(), "windows-only");
        l.stop();
    }
}
