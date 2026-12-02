"""MOTIF — the settings (each one a hidden live.dial = a Live parameter: saved with the set, automatable).
(name, Live long name, min, max, default, integer?)"""
SPEC = [
    ("part", "Part", 0, 2, 0, True),            # BASS, LEAD, STAB
    ("style", "Style", 0, 2, 0, True),          # MINIMAL, ORG HOUSE, ORG TECHNO
    ("key", "Key", 0, 11, 9, True),             # C .. B (default A)
    ("scale", "Scale", 0, 5, 0, True),          # MINOR, MAJOR, DORIAN, PHRYGIAN, PHRYG DOM, HARM MINOR
    ("oct", "Octave", 0, 4, 2, True),           # -2 .. +2
    ("bars", "Length", 0, 3, 2, True),          # 1, 2, 4, 8 bars
    ("density", "Density", 0, 1, 0.5, False),
    ("variation", "Variation", 0, 1, 0.5, False),
    ("gate", "Gate", 0, 1, 0.5, False),
    ("accent", "Accent", 0, 1, 0.5, False),
    ("swing", "Swing", 0, 1, 0.0, False),      # 0 = on the grid .. 100 % = heavy swing of the off 16ths
    ("prob", "Probability", 0, 1, 0.0, False),   # 0 = every note plays .. up = notes drop out at random, each pass anew
    ("seed", "Seed", 1, 30000, 1, True),       # a safe integer range for a Live parameter
    ("link", "Link", 0, 1, 1, True),
    ("play", "Play", 0, 1, 1, True),          # plays the pattern with Live's transport
    ("shift", "Shift", 0, 127, 0, True),      # the pattern moved by this many 16ths (the arrows under the dials)
]
