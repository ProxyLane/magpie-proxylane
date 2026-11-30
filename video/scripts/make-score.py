"""Synthesize the music bed for the agent demo from sine partials and filtered noise.

The score follows src/vo.json: a tense, sparse pulse while Nova gets blocked,
a breath of silence on "What if", then a warm major progression with a soft
arpeggio for the product half and a held chord under the end card.
No samples, so the film carries no third-party audio. Writes public/score.wav.
"""

import json
import wave
from pathlib import Path

import numpy as np

RATE = 48000
ROOT = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(11)


def midi(note: float) -> float:
    return 440.0 * 2 ** ((note - 69) / 12)


def lowpass(signal: np.ndarray, cutoff: float) -> np.ndarray:
    alpha = 1 - np.exp(-2 * np.pi * cutoff / RATE)
    out = np.empty_like(signal)
    acc = 0.0
    for i, value in enumerate(signal):
        acc += alpha * (value - acc)
        out[i] = acc
    return out


def pad(notes: list[int], seconds: float, level: float = 0.06) -> np.ndarray:
    """Detuned sine pad with slow attack and release."""
    n = int(seconds * RATE)
    x = np.arange(n) / RATE
    out = np.zeros(n)
    for note in notes:
        for detune in (-0.07, 0.0, 0.07):
            f = midi(note + detune)
            out += np.sin(2 * np.pi * f * x + rng.uniform(0, 6.28)) + 0.18 * np.sin(4 * np.pi * f * x)
    env = np.minimum(1, x / 1.2) * np.minimum(1, (seconds - x) / 1.0).clip(0, 1)
    return out / (len(notes) * 3) * env * level * 6


def pluck(note: int, seconds: float = 0.9, level: float = 0.05) -> np.ndarray:
    n = int(seconds * RATE)
    x = np.arange(n) / RATE
    f = midi(note)
    tone = np.sin(2 * np.pi * f * x) + 0.3 * np.sin(4 * np.pi * f * x) + 0.08 * np.sin(6 * np.pi * f * x)
    env = (1 - np.exp(-x / 0.004)) * np.exp(-x / 0.28)
    return tone * env * level


def pulse(seconds: float = 0.35, level: float = 0.09) -> np.ndarray:
    """Low muted heartbeat for the blocked section."""
    n = int(seconds * RATE)
    x = np.arange(n) / RATE
    f = 55 * np.exp(-x * 6) + 42
    return np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.exp(-x / 0.12) * level


def place(track: np.ndarray, clip: np.ndarray, at: float) -> None:
    start = int(at * RATE)
    end = min(start + len(clip), len(track))
    if end > start:
        track[start:end] += clip[: end - start]


def main() -> None:
    vo = json.loads((ROOT / "src" / "vo.json").read_text())
    starts = {line["id"]: line["start"] for line in vo["lines"]}
    total = vo["total"] + 3.2
    left = np.zeros(int(total * RATE))

    # Hook: a tight minor pulse under "Five AI accounts. One shared IP."
    reveal = starts["reveal"]
    beat = 60 / 100
    for chord, at in (([57, 64, 69, 72], 0.0), ([53, 60, 65, 69], starts["banned"])):
        place(left, pad(chord, (reveal - at) + 1.0, 0.05), at)
    t = 0.2
    while t < reveal - 0.4:
        place(left, pulse(0.35, 0.07), t)
        t += beat

    # Product: a warm major progression with a soft arpeggio, lifting on each step.
    end = starts["end"]
    progression = [[60, 64, 67, 72], [55, 62, 67, 71], [57, 60, 64, 69], [53, 60, 65, 69]]
    bar = beat * 4
    t, index = reveal - 0.15, 0
    for step, note in enumerate([64, 67, 72, 76]):
        place(left, pluck(note, 1.2, 0.035), t + step * 0.12)
    while t < end - 0.2:
        chord = progression[index % 4]
        place(left, pad(chord, bar + 1.2, 0.06), t)
        for step in range(8):
            note = chord[step % 4] + (12 if step >= 4 else 0)
            place(left, pluck(note, level=0.03), t + step * beat / 2)
        place(left, pulse(0.3, 0.055), t)
        place(left, pulse(0.3, 0.045), t + beat * 2)
        t += bar
        index += 1

    # End card: an open chord that resolves and holds.
    for step, note in enumerate([72, 76, 79, 84]):
        place(left, pluck(note, 1.6, 0.04), end + step * 0.16)
    place(left, pad([60, 67, 72, 76, 79], total - end, 0.075), end - 0.1)

    left = lowpass(left, 5200)
    right = np.roll(left, int(0.011 * RATE)) * 0.96
    stereo = np.stack([left, right], axis=1)
    fade = np.minimum(1, (total - np.arange(len(left)) / RATE) / 1.2).clip(0, 1)
    stereo *= fade[:, None]
    stereo /= max(1e-9, np.abs(stereo).max()) / 0.5

    with wave.open(str(ROOT / "public" / "score.wav"), "wb") as out:
        out.setnchannels(2)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes((stereo * 32767).astype(np.int16).tobytes())
    print(f"score {total:.1f}s")


if __name__ == "__main__":
    main()
