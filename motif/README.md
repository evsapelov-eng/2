# ostinato sequencer — techno / organic pattern generator and sequencer (Max for Live MIDI effect)

(the code and its folder keep the working name MOTIF)

Generates bass lines, lead / arpeggio sequences and chord stabs in the style of **minimal techno**, **organic house**
and **organic techno**, writes them into its own Session clip "ostinato live", which Live plays (sample-accurate, in time with the click); every change
goes into that clip while it loops; Write keeps a copy as a new clip. Put it on a MIDI track
before any instrument (Diva, an External Instrument to a hardware synth …).

PART (BASS / LEAD / STAB), STYLE, KEY, SCALE (minor, major, Dorian, Phrygian, Phrygian dominant, harmonic minor),
OCTAVE, LENGTH (1/2/4/8 bars); DENSITY (sparse → dense, a denser pattern contains the sparser one), VARIATION
(0 = one note, only rhythm → more scale movement), GATE, ACCENT, SWING (0 = on the grid), PROBABILITY (each note its own chance, drawn anew every pass),
SHIFT arrows (the pattern one 16th left / right).
Your own notes: click the roll (or the big movable editor window) to add / remove notes; the edits ride on top
of the generated pattern and are saved with the set. NEW = a new seed (kept in a pattr, not a Live dial, not shown), MUTATE = a close variation, BACK = the previous one. PLAY = launch / stop MOTIF's clip;
WRITE = a copy as a new clip. ARP: the pattern's rhythm (and shape) plays the keys you hold (HOLD = latch) — MOTIF's clip then
carries roles (notes 0..23) and src/arp.js (a js in the MIDI path, immediate) turns each role into your held note.

Harmony: a library of genre progressions per style + free walks by each style's moves; bass, arp and stabs follow it.
MIDI map: transparent live.* controls over every knob and button (Live maps only visible live.* objects).

The rules of each style and where they come from: [docs/STYLE_RESEARCH.md](docs/STYLE_RESEARCH.md).

| Path | What |
|---|---|
| `src/core.js` | the generator (ES5, runs in Max and in node) |
| `src/ui.js` | panel + LiveAPI clip writer (jsui) |
| `src/arp.js` | the arp: roles from MOTIF's clip -> your held keys (a [js] between midiin and midiout) |
| `src/editor.js` | the big note editor (its own jsui window) |
| `tools/spec.py` | the settings = Live parameters |
| `tools/build_device.py` | bundle + patch + `.amxd` (type `mmmm`, MIDI effect) + zip |
| `tools/preview.js` | the panel in node with a fake Live set (tests, screenshots) |
| `tools/analyze.js` | analysis of real tracks' MIDI (grid, cycle, degrees, lengths, swing, accents) → archetypes — see [docs/REAL_TRACKS.md](docs/REAL_TRACKS.md) |
| `tools/examples.js` | example `.mid` files + a rough audio sketch → `examples/` |

```
npm test      # 71 tests: style rules, generator, patch, clip writing (fake Live)
npm run dist  # dist/MOTIF_v<version>_test_build.zip
node tools/examples.js
```
Status: STATIC VALID + tests. Not yet opened in Max / Live.
