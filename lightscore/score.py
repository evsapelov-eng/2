"""Light score: turns analysis time series into per-frame light channels and cues.

The system (see README.md, «Система»):
  dynamics  -> intensity      (how loud = how bright)
  harmony   -> colour         (key on the circle of fifths = hue; minor = cooler)
  timbre    -> colour temp    (bright spectrum = more white in the colour)
  rhythm    -> movement       (kick/snare/beat = pulses, L/R call-and-response)
  structure -> scenes         (sections = palettes and cues; drops = blinder/strobe)
"""
from __future__ import annotations

import colorsys
import numpy as np

from analyze import FPS, PITCHES, _smooth


def key_hue(tonic: int, mode: str) -> float:
    """Hue in degrees. Neighbouring keys on the circle of fifths get neighbouring colours:
    C red, G orange, D amber/yellow, A lime, E green, B teal, F# cyan, C# azure,
    G# blue, D#/Eb violet, A#/Bb magenta, F rose. Minor keys lean 20 deg toward blue."""
    pos = (tonic * 7) % 12
    h = pos * 30.0
    if mode == "minor":
        h = h + _ang(h, 230.0) * 0.2
    return h % 360


def _ang(a, b):
    """Signed shortest angle from a to b, degrees."""
    return (b - a + 180.0) % 360.0 - 180.0


def env_follow(x: np.ndarray, attack_s: float, release_s: float) -> np.ndarray:
    a = 1 - np.exp(-1 / (max(attack_s, 1e-3) * FPS))
    r = 1 - np.exp(-1 / (max(release_s, 1e-3) * FPS))
    out = np.empty_like(x)
    v = 0.0
    for i, s in enumerate(x):
        v += (s - v) * (a if s > v else r)
        out[i] = v
    return out


def pulse_track(n: int, frames: list[int], decay_s: float, amps=None) -> np.ndarray:
    """Sharp attack, exponential decay at each event frame."""
    imp = np.zeros(n)
    for j, f in enumerate(frames):
        if 0 <= f < n:
            imp[f] = max(imp[f], 1.0 if amps is None else amps[j])
    k = np.exp(-np.arange(int(decay_s * FPS * 4) + 1) / (decay_s * FPS))
    out = np.zeros(n)
    for f in np.nonzero(imp)[0]:
        seg = k[: n - f] * imp[f]
        out[f:f + len(seg)] = np.maximum(out[f:f + len(seg)], seg)
    return out


def build_score(an: dict, rig: dict) -> dict:
    R = rig["rules"]
    n = an["frames"]
    loud, bands, bright = an["loud"], an["bands"], an["brightness"]
    sections = an["sections"]
    beats = an["beats"]

    # ---- section mood & palette ---------------------------------------------
    energies = np.array([s["energy"] for s in sections])
    for s in sections:
        e = s["energy"]
        s["mood"] = "calm" if e < 0.35 else ("peak" if e > 0.66 else "drive")
        s["hue"] = round(key_hue(s["tonic"], s["mode"]), 1)
        s["accent_hue"] = round((s["hue"] + 150) % 360, 1)   # split-complementary for the back
        s["sat"] = 0.95 if s["mode"] == "major" else 0.85
        s["sat"] *= 1.0 - 0.25 * s["brightness"] * e           # bright, loud mix -> paler, whiter

    # frame-wise base hue/sat, crossfaded over one bar at boundaries
    bar = int(round(4 * 60 / max(an["tempo"], 40) * FPS))
    base_h = np.zeros(n); acc_h = np.zeros(n); base_s = np.zeros(n)
    for s in sections:
        base_h[s["start_frame"]:s["end_frame"]] = s["hue"]
        acc_h[s["start_frame"]:s["end_frame"]] = s["accent_hue"]
        base_s[s["start_frame"]:s["end_frame"]] = s["sat"]
    base_h = _circ_smooth(base_h, bar / FPS)
    acc_h = _circ_smooth(acc_h, bar / FPS)
    base_s = _smooth(base_s, bar / FPS)

    # harmonic drift inside a section: the local chord pulls the hue a little
    chroma = an["chroma"]
    ang = np.deg2rad(((np.arange(12) * 7) % 12) * 30.0)
    vx, vy = (np.cos(ang)[:, None] * chroma).sum(0), (np.sin(ang)[:, None] * chroma).sum(0)
    vx, vy = _smooth(vx, 3.0), _smooth(vy, 3.0)
    local_h = np.rad2deg(np.arctan2(vy, vx)) % 360
    drift = np.clip(np.array([_ang(b, l) for b, l in zip(base_h, local_h)]) * 0.35,
                    -R["hue_drift_deg"], R["hue_drift_deg"])
    hue = (base_h + drift) % 360
    acc = (acc_h + drift) % 360

    # ---- intensity -----------------------------------------------------------
    loud_env = env_follow(loud, 0.04, 0.45)
    front_dim = R["front_floor"] + (1 - R["front_floor"]) * loud_env ** 1.4

    low_env = env_follow((bands["sub"] + bands["low"]) / 2, 0.02, 0.25)
    high_env = env_follow(bands["high"], 0.02, 0.18)

    sec_energy = np.zeros(n)
    for s in sections:
        sec_energy[s["start_frame"]:s["end_frame"]] = s["energy"]
    sec_energy = _smooth(sec_energy, bar / FPS)

    # ---- rhythm: call & response between back left and back right --------------
    beat_l = [b for i, b in enumerate(beats) if i % 2 == 0]
    beat_r = [b for i, b in enumerate(beats) if i % 2 == 1]
    beat_dur = 60 / max(an["tempo"], 40)
    pl = pulse_track(n, beat_l, beat_dur * 0.45)
    pr = pulse_track(n, beat_r, beat_dur * 0.45)
    t = np.arange(n) / FPS
    breathe = 0.5 + 0.5 * np.sin(2 * np.pi * t / (beat_dur * 8))   # slow 2-bar swell for calm parts

    w_pulse = np.clip((sec_energy - R["pulse_energy"]) / 0.15, 0, 1)
    calm_l = 0.25 + 0.55 * low_env * (0.6 + 0.4 * breathe)
    calm_r = 0.25 + 0.55 * low_env * (0.6 + 0.4 * (1 - breathe))
    back_l = (1 - w_pulse) * calm_l + w_pulse * (0.2 + 0.8 * np.maximum(pl, 0.35 * low_env))
    back_r = (1 - w_pulse) * calm_r + w_pulse * (0.2 + 0.8 * np.maximum(pr, 0.35 * low_env))
    back_l *= 0.4 + 0.6 * loud_env
    back_r *= 0.4 + 0.6 * loud_env

    # ---- beams: highs + snare accents, chase gets busier with energy ----------
    snare_p = pulse_track(n, an["snares"], 0.12)
    kick_p = pulse_track(n, an["kicks"], 0.10)
    beams = (0.15 + 0.85 * sec_energy) * np.clip(0.5 * high_env + 0.7 * snare_p, 0, 1)
    beams *= np.clip((sec_energy - 0.2) / 0.3, 0, 1)        # beams sleep in quiet parts

    # ---- drops & risers --------------------------------------------------------
    cues = []
    drops, risers = [], []
    for i in range(1, len(sections)):
        jump = sections[i]["energy"] - sections[i - 1]["energy"]
        if jump >= R["drop_jump"]:
            f = sections[i]["start_frame"]
            drops.append(f)
            # riser: energy climbs steadily into the drop
            es = an["energy_slow"]
            g = f
            while g > sections[i - 1]["start_frame"] and es[g - 1] <= es[g] + 0.003:
                g -= 1
            if (f - g) / FPS >= R["riser_min_s"]:
                risers.append((g, f))

    blinder = pulse_track(n, drops, 0.9)

    # strobe: strongest hits in peak passages, rate-limited; ramps on risers
    strobe = np.zeros(n); strobe_rate = np.zeros(n)
    hits, last = [], -10 ** 9
    gap = int(R["strobe_min_gap_s"] * FPS)
    cand = sorted(set(an["kicks"]) | set(an["snares"]))
    onset = an["onset"]
    for f in cand:
        if loud_env[f] >= R["strobe_min_energy"] and sec_energy[f] >= 0.6 and onset[f] > 0.75 and f - last >= gap:
            hits.append(f); last = f
    strobe = np.maximum(strobe, pulse_track(n, hits, 0.05))
    for g, f in risers:
        ramp = np.linspace(0, 1, f - g) ** 2
        strobe_rate[g:f] = np.maximum(strobe_rate[g:f], ramp)
        strobe[g:f] = np.maximum(strobe[g:f], 0.25 * ramp)
    for f in drops:                                          # one-bar full burst on the drop
        strobe[f:f + bar // 2] = 1.0
        strobe_rate[f:f + bar // 2] = 1.0

    # ---- blackout in silence ------------------------------------------------------
    silent = env_follow(loud, 0.01, 0.2) < R["blackout_below"]
    front_dim[silent] = 0
    for arr in (back_l, back_r, beams, strobe, blinder):
        arr[silent] = 0

    # ---- white mix: a bright spectrum pulls colours toward white -----------------
    sat = np.clip(base_s * (1 - 0.3 * env_follow(bright, 0.1, 0.6) * loud_env), 0.15, 1)
    sat_front = sat * 0.7                                     # faces: softer colour
    sat_beams = np.clip(sat * 0.6 + 0.2 * (1 - sec_energy), 0.1, 1)

    groups = {
        "front":   {"dim": front_dim, "hue": hue, "sat": sat_front},
        "back_l":  {"dim": back_l, "hue": acc, "sat": sat},
        "back_r":  {"dim": back_r, "hue": acc, "sat": sat},
        "beams":   {"dim": beams, "hue": (hue + 0) % 360, "sat": sat_beams},
        "strobe":  {"dim": strobe, "rate": strobe_rate},
        "blinder": {"dim": blinder},
    }
    for g in groups.values():
        for k, v in g.items():
            if k != "hue":
                g[k] = np.clip(v, 0, 1)

    # ---- cue list -----------------------------------------------------------------
    for s in sections:
        cues.append({"t": s["start"], "frame": s["start_frame"], "type": "scene",
                     "label": f"Сцена {s['index'] + 1}: {s['key']}, {s['mood']}",
                     "section": s["index"], "value": round(s["energy"], 2)})
    for f in drops:
        cues.append({"t": f / FPS, "frame": f, "type": "drop", "label": "Дроп: блиндер + строб", "value": 1})
    for g, f in risers:
        cues.append({"t": g / FPS, "frame": g, "type": "riser", "label": f"Нарастание {round((f - g) / FPS, 1)} с",
                     "value": 1, "end": f / FPS})
    for f in hits:
        cues.append({"t": f / FPS, "frame": f, "type": "strobe", "label": "Вспышка", "value": round(float(onset[f]), 2)})
    cues.sort(key=lambda c: (c["t"], c["type"]))

    return {
        "groups": groups,
        "cues": cues,
        "drops": drops, "risers": risers, "strobe_hits": hits,
        "pulse_l": beat_l, "pulse_r": beat_r, "w_pulse": w_pulse,
        "kick_p": kick_p,
    }


def _circ_smooth(h: np.ndarray, seconds: float) -> np.ndarray:
    r = np.deg2rad(h)
    x, y = _smooth(np.cos(r), seconds), _smooth(np.sin(r), seconds)
    return np.rad2deg(np.arctan2(y, x)) % 360


def rgb(hue_deg, sat, dim):
    """Vectorised HSV -> RGB 0..1."""
    h = np.atleast_1d(hue_deg) / 360.0
    s = np.broadcast_to(sat, h.shape); v = np.broadcast_to(dim, h.shape)
    out = np.array([colorsys.hsv_to_rgb(a, b, c) for a, b, c in zip(h, s, v)])
    return out
