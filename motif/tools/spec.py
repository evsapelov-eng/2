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
    ("play", "Play", 0, 1, 0, True),          # MOTIF's own clip plays (and starts again with Live's transport)
    ("shift", "Shift", 0, 127, 0, True),
    ("arp", "Arp", 0, 1, 0, True),            # the pattern's rhythm plays the keys you hold
    ("hold", "Hold", 0, 1, 0, True),          # ARP: the chord stays after you let go
    # actions as Live parameters (momentary buttons): MIDI-mappable
    ("btn_new", "New", 0, 1, 0, True),
    ("btn_back", "Back", 0, 1, 0, True),
    ("btn_mutate", "Mutate", 0, 1, 0, True),
    ("btn_write", "Write", 0, 1, 0, True),
    ("btn_left", "Shift Left", 0, 1, 0, True),
    ("btn_right", "Shift Right", 0, 1, 0, True),
]

# MIDI MAP: Live maps a controller only onto a VISIBLE live.* control. These parameters therefore get a transparent
# live.dial / live.text laid exactly over the control the panel draws (presentation rect = the panel's own hit box,
# checked by tests/device.test.js). kind: dial | toggle | button (momentary). The others stay hidden (automatable).
OVERLAY = {
    "density": ("dial", 448, 6, 48, 56), "variation": ("dial", 498, 6, 48, 56), "gate": ("dial", 548, 6, 48, 56),
    "accent": ("dial", 448, 86, 48, 56), "swing": ("dial", 498, 86, 48, 56), "prob": ("dial", 548, 86, 48, 56),
    "play": ("toggle", 10, 139, 52, 20),
    "btn_new": ("button", 604, 8, 52, 26), "btn_back": ("button", 604, 38, 52, 20), "btn_mutate": ("button", 604, 62, 52, 20),
    "btn_write": ("button", 604, 90, 52, 26), "arp": ("toggle", 604, 122, 52, 20), "hold": ("toggle", 604, 145, 52, 18),
    "btn_left": ("button", 492, 148, 26, 16), "btn_right": ("button", 526, 148, 26, 16),
}
