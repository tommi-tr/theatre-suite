"""
Builds the sound that comes with Diaframma: the soft chime of "Test output".

It is synthesised here from scratch (no recordings, no licences to worry
about). Run it again to rebuild it:

    python3 apps/diaframma/tools/make_sounds.py

Needs Python 3 with numpy, and ffmpeg (for Ogg Vorbis).
The files go to apps/diaframma/src-tauri/sounds/ and are bundled with the app.
"""

import os
import subprocess
import tempfile
import wave

import numpy as np

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), "..", "src-tauri", "sounds")


def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def place(dst, src, at):
    i = int(at * SR)
    j = min(len(dst), i + len(src))
    if j > i:
        dst[i:j] += src[: j - i]


def normalize(y, peak_db=-1.0):
    peak = np.max(np.abs(y)) or 1.0
    return y / peak * 10 ** (peak_db / 20)


def fade_edges(y, fin=0.005, fout=0.05):
    n_in, n_out = int(fin * SR), int(fout * SR)
    y = y.copy()
    if y.ndim == 1:
        y[:n_in] *= np.linspace(0, 1, n_in)
        y[-n_out:] *= np.linspace(1, 0, n_out)
    else:
        y[:n_in] *= np.linspace(0, 1, n_in)[:, None]
        y[-n_out:] *= np.linspace(1, 0, n_out)[:, None]
    return y


def write(name, y, quality=5):
    y = np.asarray(y, dtype=np.float64)
    if y.ndim == 1:
        y = y[:, None]
    data = (np.clip(y, -1, 1) * 32767).astype("<i2")
    os.makedirs(OUT, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        wav_path = os.path.join(td, "x.wav")
        with wave.open(wav_path, "wb") as w:
            w.setnchannels(data.shape[1])
            w.setsampwidth(2)
            w.setframerate(SR)
            w.writeframes(data.tobytes())
        dst = os.path.join(OUT, name + ".ogg")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", wav_path, "-c:a", "libvorbis", "-q:a", str(quality), "-map_metadata", "-1", dst],
            check=True,
        )
    print(f"{name}.ogg  {len(y) / SR:5.1f} s  {os.path.getsize(dst) // 1024} KB")


# ---------------------------------------------------------------- sounds


def output_check():
    """Soft sound for "Test output" in the Settings: a gentle chime on the left, then on the right, then on both.

    Quiet on purpose (peak -18 dBFS), no harsh partials, slow attack: it can be played in an empty theatre
    or in the middle of a rehearsal without startling anyone, and it tells left from right.
    """
    total = 3.2
    out = np.zeros((int(total * SR), 2))

    def chime(f0, sec=1.0):
        t = t_axis(sec)
        y = np.sin(2 * np.pi * f0 * t) + 0.18 * np.sin(2 * np.pi * f0 * 2 * t) * np.exp(-t / 0.25)
        a = np.clip(t / 0.06, 0, 1) ** 2  # slow, rounded attack
        return y * a * np.exp(-t / 0.32)

    place(out[:, 0], chime(440.0), 0.15)
    place(out[:, 1], chime(587.33), 1.25)
    both = chime(440.0, 1.4) * 0.7 + chime(587.33, 1.4) * 0.7
    place(out[:, 0], both, 2.2 - 0.2)
    place(out[:, 1], both, 2.2 - 0.2)
    return fade_edges(normalize(out, -18.0), 0.01, 0.2)


SOUNDS = [
    ("output-check", output_check),
]

if __name__ == "__main__":
    import sys

    only = sys.argv[1:]  # e.g. `make_sounds.py output-check` builds just that one
    for name, fn in SOUNDS:
        if not only or name in only:
            write(name, fn())
