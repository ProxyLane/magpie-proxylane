"""Voice the agent demo with Kokoro (Apache-2.0 weights) and lay out the timeline.

Usage: KOKORO_DIR=/path/with/kokoro-v1.0.int8.onnx+voices-v1.0.bin \
       uv run --no-project --with kokoro-onnx --with soundfile python -I scripts/make-voice.py

Writes public/vo/<id>.wav for every line and src/vo.json with each line's
start, duration and approximate word timings, so scenes and captions follow
the voice instead of hand-typed frame numbers.
"""

import json
import os
import re
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
VOICE = os.environ.get("VOICE", "af_heart")
SPEED = float(os.environ.get("SPEED", "1.08"))
LEAD_IN = 0.4

# (id, scene, text spoken, caption text or None to reuse spoken text, pause after in seconds)
LINES = [
    ("five", "hook", "Five AI accounts.", None, 0.15),
    ("shared", "hook", "One shared IP.", None, 0.2),
    ("banned", "hook", "That's how accounts get banned.", None, 0.45),
    ("reveal", "reveal", "ProxyLane for magpie shows where every account really leaves from.", None, 0.35),
    ("connect", "give", "Connect ProxyLane once.", None, 0.2),
    ("give", "give", "One click gives each account its own static home IP.", None, 0.4),
    ("more", "more", "Need more IPs? Get them on ProxyLane dot dev, twenty percent off your first order.",
     "Need more IPs? Get them on proxylane.dev, 20% off your first order.", 0.4),
    ("labels", "labels", "Every IP labeled, so you always know who uses what.", None, 0.45),
    ("end", "end", "One account. One IP. ProxyLane.", None, 0.9),
]


def word_timings(text: str, duration: float) -> list[dict]:
    """Spread words over the clip by weight: letters plus a pause bonus after punctuation."""
    words = text.split()
    weights = []
    for word in words:
        weight = len(re.sub(r"[^\w%]", "", word)) + 2
        if word[-1] in ".?!":
            weight += 6
        elif word[-1] in ",":
            weight += 3
        weights.append(weight)
    total = sum(weights)
    cursor = 0.0
    out = []
    for word, weight in zip(words, weights):
        span = duration * weight / total
        out.append({"w": word, "t": round(cursor, 3)})
        cursor += span
    return out


def main() -> None:
    model_dir = Path(os.environ["KOKORO_DIR"])
    kokoro = Kokoro(str(model_dir / "kokoro-v1.0.int8.onnx"), str(model_dir / "voices-v1.0.bin"))
    out_dir = ROOT / "public" / "vo"
    out_dir.mkdir(parents=True, exist_ok=True)

    cursor = LEAD_IN
    timeline = []
    for line_id, scene, spoken, caption, pause in LINES:
        audio, rate = kokoro.create(spoken, voice=VOICE, speed=SPEED, lang="en-us")
        audio = trim(audio, rate)
        sf.write(out_dir / f"{line_id}.wav", audio, rate)
        duration = len(audio) / rate
        caption_text = caption or spoken
        timeline.append({
            "id": line_id,
            "scene": scene,
            "start": round(cursor, 3),
            "duration": round(duration, 3),
            "caption": caption_text.rstrip("."),
            "words": word_timings(caption_text, duration),
        })
        print(f"{line_id:8s} {cursor:6.2f}s +{duration:5.2f}s  {spoken}")
        cursor += duration + pause

    (ROOT / "src" / "vo.json").write_text(json.dumps({"voice": VOICE, "total": round(cursor, 3), "lines": timeline}, indent=1))
    print(f"total {cursor:.2f}s")


def trim(audio: np.ndarray, rate: int) -> np.ndarray:
    """Cut leading and trailing silence so line starts land on the first syllable."""
    level = np.abs(audio) > 0.01
    if not level.any():
        return audio
    first = max(int(np.argmax(level)) - int(0.02 * rate), 0)
    last = min(len(audio) - int(np.argmax(level[::-1])) + int(0.08 * rate), len(audio))
    return audio[first:last]


if __name__ == "__main__":
    main()
