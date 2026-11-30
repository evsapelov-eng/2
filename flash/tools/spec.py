"""FLASH — the one table of sound parameters.

tools/make_engine.py writes from it: the Params + modulation block of gen/flash.genexpr and the
SPEC block of js/flash_ui.js. tools/build_device.py makes the Live parameters from it.
Every sound knob is 0..1 inside the engine; the maps to bars / Hz / dB are in the engine
(gen/voice.part.genexpr) and, the same formulas, in the panel (js/flash_ui.js valueText / model).
"""

# knobs (modulation destinations): (name, section, panel label, Live long name, default)
# NB the ORDER matters: the per-rise random value of a knob is hash(rise number, its index here)
# in the engine AND in the panel (the display shows the real last rise).
KNOBS = [
    # BUILD: how the rise moves in time
    ("len", "BUILD", "LENGTH", "Length", 0.667),          # SYNC: 1 beat .. 16 bars (13 steps); free: 0.25 .. 32 s
    ("crv", "BUILD", "CURVE", "Build Curve", 0.62),       # 0 = rises at once .. 0.5 = straight .. 1 = all at the end
    ("rel", "BUILD", "TAIL", "Tail", 0.45),               # after the note-off: 10 ms (cut) .. 10 s, reverb included
    ("fall", "BUILD", "FALL", "Fall", 0.0),               # how far the sweep goes back down in the tail
    ("ride", "RIDE", "RIDE", "Ride", 0.0),                # MAN: the rise follows this knob (map it to a fader)
    # NOISE: the core hiss
    ("nz_amt", "NOISE", "NOISE", "Noise", 0.75),
    ("nz_col", "NOISE", "COLOR", "Noise Color", 0.5),     # dark (brown) .. white .. bright
    # FILTER: one sweep for noise + tone, FROM -> TO
    ("f_to", "FILTER", "TO", "Filter To", 0.9),           # 30 Hz .. 19 kHz
    ("f_from", "FILTER", "FROM", "Filter From", 0.32),
    ("f_res", "FILTER", "RESO", "Resonance", 0.3),
    ("f_type", "FILTER", "TYPE", "Filter Type", 0.0),     # LP .. BP .. HP
    # AIR: wind / breath — two wandering resonant bands
    ("air_amt", "AIR", "AIR", "Air", 0.25),
    ("air_hi", "AIR", "HEIGHT", "Air Height", 0.45),
    ("air_mot", "AIR", "MOTION", "Air Motion", 0.4),
    ("air_howl", "AIR", "HOWL", "Air Howl", 0.35),
    # TONE: pitched layer (supersaw, or Shepard with SHEP), MIDI note = pitch
    ("tn_amt", "TONE", "TONE", "Tone", 0.0),
    ("tn_rise", "TONE", "RISE", "Tone Rise", 0.67),       # 0 .. +36 semitones over the build
    ("tn_spr", "TONE", "SPREAD", "Tone Spread", 0.4),
    # MOTION: chop (accelerating gate) + auto-pan
    ("gt_amt", "MOTION", "GATE", "Gate", 0.0),
    ("gt_rate", "MOTION", "RATE", "Gate Rate", 0.5),      # 1/2 .. 1/64 note
    ("gt_acc", "MOTION", "ACCEL", "Gate Accel", 0.5),     # 0 .. 3 doublings during the build
    ("pan", "MOTION", "PAN", "Auto Pan", 0.0),
    # WARP (v0.2): tuned comb resonator + ring modulator, both follow the tone pitch (note + RISE)
    ("comb", "WARP", "COMB", "Comb", 0.0),
    ("cfb", "WARP", "FEEDBACK", "Comb Feedback", 0.6),
    ("ring", "WARP", "RING", "Ring Mod", 0.0),
    # GRIT
    ("drv", "GRIT", "DRIVE", "Drive", 0.0),
    ("crush", "GRIT", "CRUSH", "Crush", 0.0),
    # SPACE
    ("verb", "SPACE", "VERB", "Reverb", 0.3),
    ("size", "SPACE", "SIZE", "Reverb Size", 0.6),
    ("width", "SPACE", "WIDTH", "Width", 0.7),
    # OUT
    ("level", "OUT", "LEVEL", "Level", 0.72),
    ("swell", "OUT", "SWELL", "Swell", 0.85),             # 0 = flat level .. 1 = from silence to full
    ("tune", "OUT", "TUNE", "Tune", 0.5),                 # tone pitch +-24 st
]
NAMES = [k[0] for k in KNOBS]

# on/off switches (not modulation destinations): (name, section, panel label, Live long name, default)
SWITCHES = [
    ("sw_sync", "BUILD", "SYNC", "Sync", 1),       # LENGTH in beats / bars of Live's tempo
    ("sw_shot", "BUILD", "1SHOT", "One Shot", 0),  # the rise runs its full length (note-off ignored), then releases
    ("sw_man", "RIDE", "MAN", "Manual", 0),        # the rise follows RIDE instead of time
    ("sw_shep", "TONE", "SHEP", "Shepard", 0),     # TONE = endless Shepard glide instead of the supersaw
    ("sw_norm", "OUT", "NORM", "Auto Level", 1),  # v0.2: slow auto-level of the sound (before SWELL): wild settings stay usable
]

# modulation sources: (name, panel label, Live long name, default amount, depth prefix)
SOURCES = [("vel_amt", "VELOCITY", "Velocity Amount", 0.5, "v_"),
           ("note_amt", "NOTE", "Note Amount", 0.5, "k_"),
           ("rnd_amt", "RANDOM", "Random Amount", 0.5, "r_")]

# default cables: depth -1..1 per destination. RND gives every rise its own character.
DEPTH_DEFAULTS = {"v_level": 0.8, "v_f_to": 0.3,
                  "r_air_hi": 0.35, "r_air_mot": 0.3, "r_nz_col": 0.25, "r_f_to": 0.12, "r_pan": 0.3, "r_tn_spr": 0.3}

CENTER_NOTE = 60   # the NOTE source is 0 at C3, +1 two octaves up, -1 two octaves down


def depth_names():
    out = []
    for s in SOURCES:
        for n in NAMES:
            out.append(s[4] + n)
    return out
