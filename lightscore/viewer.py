"""Self-contained HTML viewer for a light score: waveform, spectrum, sections,
light lanes, a stage preview, and playback in sync with the track (pick the audio
file in the page; it never leaves the browser)."""
from __future__ import annotations

import json
import numpy as np

from analyze import FPS

TEMPLATE_PATH = __file__.replace("viewer.py", "viewer_template.html")


def _q(arr, scale=100):
    return np.round(np.asarray(arr, dtype=float) * scale).astype(int).tolist()


def viewer_data(an: dict, sc: dict, rig: dict, title: str) -> dict:
    groups = {}
    for name, ch in sc["groups"].items():
        groups[name] = {k: (np.round(v).astype(int).tolist() if k == "hue" else _q(v)) for k, v in ch.items()}
    return {
        "title": title,
        "duration": an["duration"], "fps": FPS, "frames": an["frames"],
        "tempo": an["tempo"], "key": an["key"],
        "wave": _q(an["wave"], 1000),
        "mel": _q(an["mel"].T, 100),           # [time][band]
        "mel_fps": FPS / max(1, FPS // 10),
        "loud": _q(an["loud"]),
        "bands": {k: _q(v) for k, v in an["bands"].items()},
        "sections": [{k: s[k] for k in ("index", "start", "end", "key", "mood", "energy", "hue", "accent_hue",
                                        "key_confidence")} for s in an["sections"]],
        "beats": an["beats"], "downbeats": an["downbeats"],
        "groups": groups,
        "labels": {k: v["label"] for k, v in rig["groups"].items()},
        "cues": [{k: (round(v, 3) if isinstance(v, float) else v) for k, v in c.items()} for c in sc["cues"]],
    }


def write_viewer(an: dict, sc: dict, rig: dict, title: str, path: str) -> None:
    data = viewer_data(an, sc, rig, title)
    with open(TEMPLATE_PATH, encoding="utf-8") as f:
        html = f.read()
    blob = json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    html = html.replace("__TITLE__", title).replace("/*__DATA__*/null", blob)
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
