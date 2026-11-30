"""Synthesize the soft UI sound set for the ProxyLane launch film.

Every sound is generated from sine partials and filtered noise, so the
film carries no third-party audio. Run `npm run sfx` to rebuild
public/sfx/*.wav after tweaking a recipe.
"""

import wave
from pathlib import Path

import numpy as np

RATE = 48000
OUT = Path(__file__).resolve().parent.parent / "public" / "sfx"
rng = np.random.default_rng(7)


def t(seconds: float) -> np.ndarray:
    return np.arange(int(RATE * seconds)) / RATE


def envelope(n: int, attack: float, decay: float) -> np.ndarray:
    x = np.arange(n) / RATE
    rise = np.clip(x / max(attack, 1e-4), 0, 1)
    rise = np.sin(rise * np.pi / 2) ** 2
    return rise * np.exp(-np.maximum(x - attack, 0) / decay)


def lowpass(signal: np.ndarray, cutoff: float) -> np.ndarray:
    alpha = 1 - np.exp(-2 * np.pi * cutoff / RATE)
    out = np.zeros_like(signal)
    acc = 0.0
    for i, s in enumerate(signal):
        acc += alpha * (s - acc)
        out[i] = acc
    return out


def bell(freq: float, seconds: float, decay: float, partials=((1, 1.0), (2.0, 0.28), (3.01, 0.08))) -> np.ndarray:
    x = t(seconds)
    tone = sum(amp * np.sin(2 * np.pi * freq * ratio * x) * np.exp(-x / (decay / ratio)) for ratio, amp in partials)
    return tone * envelope(len(x), 0.004, decay * 4)


def save(name: str, signal: np.ndarray, peak: float) -> None:
    fade = min(len(signal), int(RATE * 0.02))
    signal = signal.copy()
    signal[-fade:] *= np.linspace(1, 0, fade)
    signal = signal / (np.max(np.abs(signal)) + 1e-9) * peak
    pcm = (np.clip(signal, -1, 1) * 32767).astype(np.int16)
    stereo = np.repeat(pcm[:, None], 2, axis=1)
    with wave.open(str(OUT / f"{name}.wav"), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(stereo.tobytes())


def tick(freq: float) -> np.ndarray:
    """Soft glassy tap for a word or a small label."""
    x = t(0.16)
    body = np.sin(2 * np.pi * freq * x) * envelope(len(x), 0.002, 0.035)
    air = lowpass(rng.normal(0, 1, len(x)), 5000) * envelope(len(x), 0.001, 0.008) * 0.25
    return body + air


def pop() -> np.ndarray:
    """Rounded bubble for a card or chip landing."""
    x = t(0.24)
    sweep = 420 + 360 * (1 - np.exp(-x / 0.03))
    phase = 2 * np.pi * np.cumsum(sweep) / RATE
    return np.sin(phase) * envelope(len(x), 0.004, 0.055) + 0.3 * np.sin(2 * phase) * envelope(len(x), 0.002, 0.02)


def thud() -> np.ndarray:
    """Muted low knock for an error landing."""
    x = t(0.36)
    sweep = 120 * np.exp(-x / 0.12) + 70
    phase = 2 * np.pi * np.cumsum(sweep) / RATE
    knock = np.sin(phase) * envelope(len(x), 0.003, 0.09)
    grit = lowpass(rng.normal(0, 1, len(x)), 900) * envelope(len(x), 0.001, 0.03) * 0.6
    sour = 0.18 * np.sin(2 * np.pi * 311 * x) * envelope(len(x), 0.004, 0.05)
    return knock + grit + sour


def blip() -> np.ndarray:
    """Two quick notes for a number or data tile."""
    a = bell(988, 0.12, 0.035)
    b = bell(1318, 0.22, 0.05)
    out = np.zeros(int(RATE * 0.3))
    out[: len(a)] += a
    start = int(RATE * 0.055)
    out[start : start + len(b)] += b * 0.9
    return out


def whoosh(seconds: float = 0.55) -> np.ndarray:
    """Soft air for a lane wipe or a route line drawing."""
    x = t(seconds)
    noise = rng.normal(0, 1, len(x))
    shape = np.sin(np.pi * np.clip(x / seconds, 0, 1)) ** 2
    cutoff = 600 + 2600 * shape
    out = np.zeros_like(noise)
    acc = 0.0
    for i, s in enumerate(noise):
        alpha = 1 - np.exp(-2 * np.pi * cutoff[i] / RATE)
        acc += alpha * (s - acc)
        out[i] = acc
    return out * shape


def success() -> np.ndarray:
    """Gentle two-note rise for a successful request."""
    out = np.zeros(int(RATE * 0.9))
    for offset, freq in ((0, 659.25), (0.09, 987.77)):
        note = bell(freq, 0.8, 0.22)
        s = int(RATE * offset)
        out[s : s + len(note)] += note[: len(out) - s]
    return out


def logo() -> np.ndarray:
    """Warm, airy chord for the logo landing."""
    seconds = 2.6
    out = np.zeros(int(RATE * seconds))
    for offset, freq, amp in ((0, 261.63, 0.7), (0.03, 392.0, 0.55), (0.06, 659.25, 0.45), (0.1, 1174.66, 0.22)):
        note = bell(freq, seconds - offset, 0.75, ((1, 1.0), (2.0, 0.18), (3.0, 0.05)))
        s = int(RATE * offset)
        out[s : s + len(note)] += note * amp
    shimmer = lowpass(rng.normal(0, 1, len(out)), 7000) * envelope(len(out), 0.08, 0.35) * 0.04
    return out + shimmer


def swell() -> np.ndarray:
    """Rising light for the logo lanes drawing in."""
    seconds = 0.9
    x = t(seconds)
    freq = 330 + 330 * (x / seconds) ** 1.6
    phase = 2 * np.pi * np.cumsum(freq) / RATE
    shape = np.sin(np.pi / 2 * np.clip(x / seconds, 0, 1)) ** 2 * np.exp(-np.maximum(x - seconds * 0.85, 0) / 0.05)
    return 0.5 * np.sin(phase) * shape + 0.6 * whoosh(seconds) * shape


OUT.mkdir(parents=True, exist_ok=True)
# Pentatonic word ticks so a headline plays a small rising phrase.
for index, freq in enumerate((1318.5, 1480.0, 1661.2, 1975.5, 2217.5, 2489.0)):
    save(f"tick{index + 1}", tick(freq), 0.5)
save("pop", pop(), 0.6)
save("thud", thud(), 0.7)
save("blip", blip(), 0.45)
save("whoosh", whoosh(), 0.5)
save("success", success(), 0.5)
save("logo", logo(), 0.7)
save("swell", swell(), 0.5)
print("wrote", sorted(p.name for p in OUT.glob("*.wav")))
