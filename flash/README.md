# FLASH — riser / noise sweep generator (Max for Live Instrument)

Risers, whooshes, wind, uplifters and downlifters for Ableton Live 12: the transitions that lead a track into a
build-up or a drop. One gen~ voice driven by a single PROGRESS (0 → 1 over LENGTH, tempo-synced, shaped by CURVE —
or by hand with RIDE). Riding on it: a stereo noise generator (dark … white … bright) through a 24 dB/oct LP/BP/HP
sweep FROM → TO, two wandering resonant "air" bands, a pitched layer (3-voice supersaw or an endless Shepard tone)
rising by up to +36 st from the MIDI note, an accelerating tempo-synced chop + auto-pan, a tuned comb resonator and a ring modulator
(WARP), drive, sample-rate crush, reverb and width, a slow auto-level (NORM) so that wild settings stay usable. Hold a note = it grows; note-off = TAIL (10 ms cut .. 10 s fade, the reverb included; FALL brings the sweep back down). 1SHOT runs the full
length by itself. 13 characters as presets, DICE (a new take on one), WILD (an experiment) and AUTO (WILD on every
new rise — SAVE keeps the one you liked), VEL / NOTE / RND patchable to any knob (RND gives every
rise its own colour), 8 user slots saved with the set.

Built on STØMP's pipeline (one gen~ codebox, Params by message, hidden live.dials, jsui panel).

| Path | What |
|---|---|
| `tools/spec.py` | the parameter table (single source) |
| `gen/voice.part.genexpr` | the voice DSP, hand-written |
| `gen/flash.genexpr` | GENERATED engine (`npm run gen`) — what goes into the codebox |
| `js/flash_ui.js` | panel; its SPEC block is generated |
| `tools/build_device.py` | patch + `.amxd` (type `iiii`) + zip |
| `tools/render.js` | offline render of every preset → `renders/flash_demo.wav` + level / brightness numbers |
| `tests/` | engine (through `tools/genexpr.js`, which also lints gen~ rules), patch, panel |

```
npm test      # spec → engine up to date + all tests
npm run dist  # dist/FLASH_v<version>_test_build.zip
npm run render [name]
```
Status: STATIC VALID + 40 tests + offline renders. Not yet opened in Max / Live.
