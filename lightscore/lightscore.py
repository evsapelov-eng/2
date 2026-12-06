#!/usr/bin/env python3
"""lightscore — световая партитура из аудио.

  python3 lightscore.py track.wav                 # один трек -> out/<имя>/
  python3 lightscore.py album/ --out shows/       # все аудиофайлы папки (12 композиций)
  python3 lightscore.py track.wav --sections 8    # задать число сцен вручную

На каждый трек: score.mid (MIDI для пульта), cues.csv (список событий),
score.json (полная партитура по кадрам), viewer.html (просмотр со звуком).
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from analyze import analyze, FPS            # noqa: E402
from score import build_score               # noqa: E402
from midi_export import export_midi         # noqa: E402
from viewer import write_viewer             # noqa: E402

AUDIO_EXT = {".wav", ".mp3", ".flac", ".aif", ".aiff", ".m4a", ".ogg"}


def load_rig(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def write_cues_csv(sc, path):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["time_s", "timecode", "type", "label", "value"])
        for c in sc["cues"]:
            t = c["t"]
            tc = f"{int(t // 3600):02d}:{int(t % 3600 // 60):02d}:{int(t % 60):02d}:{int(round((t % 1) * FPS)) % FPS:02d}"
            w.writerow([f"{t:.3f}", tc, c["type"], c["label"], c.get("value", "")])


def write_score_json(an, sc, path):
    out = {
        "file": os.path.basename(an["file"]), "duration": an["duration"], "fps": FPS,
        "tempo": an["tempo"], "key": an["key"], "sections": an["sections"], "cues": sc["cues"],
        "channels": {g: {k: np.round(v, 3).tolist() for k, v in ch.items()} for g, ch in sc["groups"].items()},
    }
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)


def process(path, out_root, rig, n_sections=None):
    name = os.path.splitext(os.path.basename(path))[0]
    out = os.path.join(out_root, name)
    os.makedirs(out, exist_ok=True)
    print(f"• {name}: анализ…", flush=True)
    an = analyze(path, n_sections)
    sc = build_score(an, rig)
    export_midi(an, sc, rig, os.path.join(out, "score.mid"))
    write_cues_csv(sc, os.path.join(out, "cues.csv"))
    write_score_json(an, sc, os.path.join(out, "score.json"))
    write_viewer(an, sc, rig, name, os.path.join(out, "viewer.html"))
    n_drops = len(sc["drops"])
    print(f"  {an['duration']:.0f} с, {an['tempo']:.0f} BPM, {an['key']}, сцен: {len(an['sections'])}, "
          f"дропов: {n_drops}, нарастаний: {len(sc['risers'])}, вспышек: {len(sc['strobe_hits'])} -> {out}")
    return {"name": name, "duration": an["duration"], "tempo": an["tempo"], "key": an["key"],
            "sections": len(an["sections"]), "drops": n_drops, "dir": name}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="аудиофайл или папка с аудиофайлами")
    ap.add_argument("--out", default="out", help="куда класть результаты (по умолчанию out/)")
    ap.add_argument("--rig", default=os.path.join(HERE, "rig.json"), help="описание приборов и MIDI-адресов")
    ap.add_argument("--sections", type=int, default=None, help="сколько сцен искать (по умолчанию ~1 на 24 с)")
    a = ap.parse_args()

    rig = load_rig(a.rig)
    if os.path.isdir(a.input):
        files = sorted(os.path.join(a.input, f) for f in os.listdir(a.input)
                       if os.path.splitext(f)[1].lower() in AUDIO_EXT)
    else:
        files = [a.input]
    if not files:
        sys.exit("Аудиофайлы не найдены.")
    summary = [process(f, a.out, rig, a.sections) for f in files]
    with open(os.path.join(a.out, "setlist.json"), "w", encoding="utf-8") as f:
        json.dump(summary, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
