"""Write the light score as a Standard MIDI File (type 1).

Track "cues":  scene notes (one note per section) on cue_channel.
Track "hits":  kicks, snares, strobe hits, blinder hits, L/R pulses, drops on hit_channel.
Track per group: CC automation (dim / hue / sat / rate), 0..127, sent only on change.

Most desks and DMX software (grandMA, ChamSys MagicQ, Onyx, Avolites, QLC+, Lightkey,
Resolume, SoundSwitch-style setups) can map MIDI notes to cues/executors and CCs to
faders/attributes. Play the .mid in a DAW alongside the track -> MIDI out -> desk.
"""
from __future__ import annotations

import mido

from analyze import FPS

TPB = 480


def _sec_to_tick(t: float, tempo_bpm: float) -> int:
    return int(round(t * tempo_bpm / 60.0 * TPB))


def _track(name, events):
    """events: list of (abs_tick, mido.Message); returns MidiTrack with delta times."""
    tr = mido.MidiTrack()
    tr.append(mido.MetaMessage("track_name", name=name, time=0))
    events.sort(key=lambda e: (e[0], 0 if e[1].type == "note_off" else 1))
    last = 0
    for tick, msg in events:
        tr.append(msg.copy(time=max(0, tick - last)))
        last = max(last, tick)
    return tr


def export_midi(an: dict, sc: dict, rig: dict, path: str, cc_fps: int = 25) -> None:
    bpm = an["tempo"] if an["tempo"] > 0 else 120.0
    mid = mido.MidiFile(type=1, ticks_per_beat=TPB)

    meta = mido.MidiTrack()
    meta.append(mido.MetaMessage("track_name", name="lightscore", time=0))
    meta.append(mido.MetaMessage("set_tempo", tempo=mido.bpm2tempo(bpm), time=0))
    meta.append(mido.MetaMessage("time_signature", numerator=4, denominator=4, time=0))
    last = 0
    for s in an["sections"]:
        tk = _sec_to_tick(s["start"], bpm)
        meta.append(mido.MetaMessage("marker", text=f"S{s['index'] + 1} {s['key']} {s['mood']}", time=tk - last))
        last = tk
    mid.tracks.append(meta)

    N = rig["notes"]
    short = TPB // 8

    def note(ch, num, vel, t, dur=short):
        tk = _sec_to_tick(t, bpm)
        vel = max(1, min(127, int(vel)))
        return [(tk, mido.Message("note_on", channel=ch - 1, note=num, velocity=vel)),
                (tk + dur, mido.Message("note_off", channel=ch - 1, note=num, velocity=0))]

    ev = []
    for s in an["sections"]:
        dur = max(short, _sec_to_tick(s["end"] - s["start"], bpm) - 1)
        ev += note(N["cue_channel"], N["cue_base_note"] + s["index"], 20 + 107 * s["energy"], s["start"], dur)
    mid.tracks.append(_track("cues (scenes)", ev))

    ev = []
    hc = N["hit_channel"]
    for f in an["kicks"]:
        ev += note(hc, N["kick"], 40 + 87 * an["kick_env"][f], f / FPS)
    for f in an["snares"]:
        ev += note(hc, N["snare"], 40 + 87 * an["snare_env"][f], f / FPS)
    for f in sc["strobe_hits"]:
        ev += note(hc, N["strobe_hit"], 127, f / FPS)
    for f in sc["drops"]:
        ev += note(hc, N["blinder_hit"], 127, f / FPS)
        ev += note(hc, N["drop"], 127, f / FPS)
    for g, f in sc["risers"]:
        ev += note(hc, N["riser_start"], 100, g / FPS, max(short, _sec_to_tick((f - g) / FPS, bpm)))
    wp = sc["w_pulse"]
    for f in sc["pulse_l"]:
        if wp[f] > 0.5:
            ev += note(hc, N["pulse_l"], 100, f / FPS)
    for f in sc["pulse_r"]:
        if wp[f] > 0.5:
            ev += note(hc, N["pulse_r"], 100, f / FPS)
    mid.tracks.append(_track("hits & accents", ev))

    step = max(1, FPS // cc_fps)
    for gname, chans in sc["groups"].items():
        g = rig["groups"].get(gname)
        if not g:
            continue
        ev = []
        for param, arr in chans.items():
            cc = g["cc"].get(param)
            if cc is None:
                continue
            prev = None
            for f in range(0, len(arr), step):
                v = arr[f] / 360.0 if param == "hue" else arr[f]
                val = int(round(min(max(v, 0), 1) * 127))
                if val != prev:
                    ev.append((_sec_to_tick(f / FPS, bpm),
                               mido.Message("control_change", channel=g["channel"] - 1, control=cc, value=val)))
                    prev = val
        mid.tracks.append(_track(f"CC {gname}", ev))

    mid.save(path)
